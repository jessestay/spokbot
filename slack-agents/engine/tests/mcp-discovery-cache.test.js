// mcp-discovery-cache.test.js — Phase 3 slice 1 (US-FW-039): MCP
// discovery disk cache.
//
// Slice 3 measured MCP discovery at ~31s per fresh process, and
// the directive poller is a fresh process every cycle, so the
// in-process discoveryCache in utils/mcpTools.js never survived
// to the next cycle: every cycle paid full rediscovery (plus
// mcp-remote auth contention with production's instances)
// before any directive work started.
//
// The contract pinned here (utils/mcpTools.js):
//  - Discovered tool lists are written to a per-server disk
//    cache in the resolved state dir (env-overridable),
//    fingerprinted by the grants file the process actually
//    resolved, with a bounded TTL.
//  - A later process with a fresh in-memory cache is served
//    from disk WITHOUT calling mcpClient.listTools again.
//  - A grants change (fingerprint mismatch), a corrupt cache
//    file, or TTL expiry falls back to live discovery.
//  - Failures are cached briefly too (the cross-process
//    extension of the in-process 60s backoff), then retried.
//  - MACF_MCP_DISCOVERY_CACHE=off disables the disk layer.
//  - The cache fails soft everywhere: a disk error must never
//    break discovery.
//
// mcpClient is mocked (no real servers spawn). A temp grants
// file is supplied via MACF_GRANTS_PATH so the fingerprint's
// input is under the test's control.

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-discovery-cache-'));
const CACHE_DIR = path.join(TMP, 'cache');
const GRANTS_FILE = path.join(TMP, 'grants.json');

const SERVER_SPEC_V1 = { command: 'true', args: ['v1'] };
const SERVER_SPEC_V2 = { command: 'true', args: ['v2'] };

function writeGrants(spec) {
  fs.writeFileSync(GRANTS_FILE, JSON.stringify({
    roles: { cacheagent: { servers: ['cacheserver'], budgets: { max_tool_calls: 4 } } },
    servers: { cacheserver: spec },
    defaults: { baseline_servers: [], max_tool_calls: 8 },
  }));
}

const TOOL_LIST = [
  { name: 'do_thing', description: 'Does a thing', inputSchema: { type: 'object', properties: { x: { type: 'string' } }, required: [] } },
];

const mockListTools = jest.fn();
jest.mock('../../engine/mcpClient', () => ({
  listTools: (...args) => mockListTools(...args),
  invokeTool: jest.fn(async () => ({})),
  closeAll: async () => {},
}));

function freshMcpTools() {
  jest.resetModules();
  return require('../../utils/mcpTools');
}

function cacheFilePath() {
  return path.join(CACHE_DIR, 'mcp-discovery-cacheserver.json');
}

const SAVED_ENV = {};
beforeAll(() => {
  for (const k of ['MACF_GRANTS_PATH', 'MACF_MCP_DISCOVERY_CACHE_DIR', 'MACF_MCP_DISCOVERY_CACHE',
    'MACF_MCP_DISCOVERY_CACHE_TTL_MS', 'MACF_MCP_DISCOVERY_CACHE_FAIL_TTL_MS', 'MACF_STATE_DIR']) {
    SAVED_ENV[k] = process.env[k];
  }
  process.env.MACF_GRANTS_PATH = GRANTS_FILE;
  process.env.MACF_MCP_DISCOVERY_CACHE_DIR = CACHE_DIR;
  process.env.MACF_STATE_DIR = TMP;
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterAll(() => {
  for (const [k, v] of Object.entries(SAVED_ENV)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  jest.restoreAllMocks();
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
});

beforeEach(() => {
  mockListTools.mockReset();
  mockListTools.mockResolvedValue(TOOL_LIST);
  delete process.env.MACF_MCP_DISCOVERY_CACHE;
  try { fs.rmSync(CACHE_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  writeGrants(SERVER_SPEC_V1);
});

describe('US-FW-039 — MCP discovery disk cache', () => {
  test('first process discovers live and writes a cache entry', async () => {
    const mcpTools = freshMcpTools();
    const defs = await mcpTools.buildMcpToolDefs('cacheagent');
    expect(Object.keys(defs)).toEqual(['mcp_cacheserver_do_thing']);
    expect(mockListTools).toHaveBeenCalledTimes(1);
    expect(mockListTools).toHaveBeenCalledWith('cacheserver');
    expect(fs.existsSync(cacheFilePath())).toBe(true);
    const entry = JSON.parse(fs.readFileSync(cacheFilePath(), 'utf8'));
    expect(entry.ok).toBe(true);
    expect(entry.server).toBe('cacheserver');
    expect(entry.tools).toEqual(TOOL_LIST);
    expect(typeof entry.fingerprint).toBe('string');
    expect(entry.fingerprint.length).toBeGreaterThan(8);
  });

  test('cache hit skips discovery in a fresh process', async () => {
    const first = freshMcpTools();
    const defs1 = await first.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1);

    // Fresh module registry = a new poll-cycle process: in-memory
    // caches are empty, so only the disk layer can serve this.
    const second = freshMcpTools();
    const defs2 = await second.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1); // unchanged
    expect(defs2).toEqual(defs1);
  });

  test('grants change invalidates the cache (fingerprint mismatch)', async () => {
    const first = freshMcpTools();
    await first.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1);

    writeGrants(SERVER_SPEC_V2); // same server set, changed spec
    const second = freshMcpTools();
    const defs = await second.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(2); // rediscovered
    expect(Object.keys(defs)).toEqual(['mcp_cacheserver_do_thing']);
  });

  test('corrupt cache file falls back to discovery and is rewritten', async () => {
    const first = freshMcpTools();
    await first.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1);

    fs.writeFileSync(cacheFilePath(), '{not json!!');
    const second = freshMcpTools();
    const defs = await second.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(2);
    expect(Object.keys(defs)).toEqual(['mcp_cacheserver_do_thing']);
    // The corrupt file has been replaced with a valid entry.
    const entry = JSON.parse(fs.readFileSync(cacheFilePath(), 'utf8'));
    expect(entry.ok).toBe(true);
    expect(entry.tools).toEqual(TOOL_LIST);
  });

  test('expired success entry is rediscovered', async () => {
    const first = freshMcpTools();
    await first.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1);

    const entry = JSON.parse(fs.readFileSync(cacheFilePath(), 'utf8'));
    entry.at = Date.now() - 25 * 60 * 60 * 1000; // 25h old, past the 6h default TTL
    fs.writeFileSync(cacheFilePath(), JSON.stringify(entry));

    const second = freshMcpTools();
    await second.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(2);
  });

  test('failed discovery is cached briefly across processes, then retried', async () => {
    mockListTools.mockRejectedValue(new Error('server down'));
    const first = freshMcpTools();
    const defs1 = await first.buildMcpToolDefs('cacheagent');
    expect(defs1).toEqual({});
    expect(mockListTools).toHaveBeenCalledTimes(1);

    // A fresh process inside the failure TTL does not pay the
    // discovery timeout again.
    const second = freshMcpTools();
    const defs2 = await second.buildMcpToolDefs('cacheagent');
    expect(defs2).toEqual({});
    expect(mockListTools).toHaveBeenCalledTimes(1);

    // After the failure entry ages out, discovery is retried.
    const entry = JSON.parse(fs.readFileSync(cacheFilePath(), 'utf8'));
    expect(entry.ok).toBe(false);
    entry.at = Date.now() - 10 * 60 * 1000; // 10 min old, past the 5 min failure TTL
    fs.writeFileSync(cacheFilePath(), JSON.stringify(entry));
    mockListTools.mockResolvedValue(TOOL_LIST);
    const third = freshMcpTools();
    const defs3 = await third.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(2);
    expect(Object.keys(defs3)).toEqual(['mcp_cacheserver_do_thing']);
  });

  test('MACF_MCP_DISCOVERY_CACHE=off restores per-process discovery', async () => {
    const first = freshMcpTools();
    await first.buildMcpToolDefs('cacheagent');
    expect(mockListTools).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(cacheFilePath())).toBe(true);

    process.env.MACF_MCP_DISCOVERY_CACHE = 'off';
    try {
      const second = freshMcpTools();
      await second.buildMcpToolDefs('cacheagent');
      expect(mockListTools).toHaveBeenCalledTimes(2);
    } finally {
      delete process.env.MACF_MCP_DISCOVERY_CACHE;
    }
  });
});
