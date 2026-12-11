// mcp-server-by-url.test.js — US-FW-069 (registry US-149):
// a custom MCP server can be registered by URL as well as
// by command, in the same grants configuration.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/mcpServerConfig.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: persona campaign row #33 (custom MCP servers by URL
// or command), scored WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT
// on 2026-11-29. Command servers work (25+ in grants config,
// MCP suites green), but engine/mcpClient.js connects only
// via StdioClientTransport and throws "has no command
// configured" for any server without a command, so a URL-only
// MCP server cannot be registered at all.
//
// The contract pinned here (all pure; no network):
//  - classifyServerConfig(config) -> 'stdio' | 'http' | 'invalid'
//      command-only -> 'stdio'; url-only -> 'http';
//      neither or both -> 'invalid' (never silently resolved)
//  - validateServerConfig(name, config) ->
//      { ok: true, transport } | { ok: false, transport: null, errors }
//      refuses: neither field, both fields, non-http(s) url,
//      url with embedded credentials (error never contains
//      the credential value)
//  - buildTransportSpec(config, env) ->
//      stdio: { type: 'stdio', command, args }
//      http:  { type: 'streamable-http', url, headers } with
//             ${VAR} header placeholders expanded from env;
//             a missing env var -> null (no invented value);
//      invalid config -> null (fail closed, no fallback)
//  - validateServerConfigs(servers) -> per-name results; one
//      invalid entry never poisons the valid servers beside it
'use strict';

const {
  classifyServerConfig,
  validateServerConfig,
  buildTransportSpec,
  validateServerConfigs,
} = require('../../utils/mcpServerConfig');

describe('mcpServerConfig — MCP server by URL or command (US-149)', () => {
  test('MU-a a command-only config is a valid stdio server whose spec preserves command and args', () => {
    const config = { command: 'node', args: ['server.js', '--stdio'] };
    expect(classifyServerConfig(config)).toBe('stdio');
    const res = validateServerConfig('local-tool', config);
    expect(res.ok).toBe(true);
    expect(res.transport).toBe('stdio');
    const spec = buildTransportSpec(config, {});
    expect(spec.type).toBe('stdio');
    expect(spec.command).toBe('node');
    expect(spec.args).toEqual(['server.js', '--stdio']);
  });

  test('MU-b a url-only https config is a valid http server whose spec carries the url', () => {
    const config = { url: 'https://mcp.example.com/mcp' };
    expect(classifyServerConfig(config)).toBe('http');
    const res = validateServerConfig('hosted-tool', config);
    expect(res.ok).toBe(true);
    expect(res.transport).toBe('http');
    const spec = buildTransportSpec(config, {});
    expect(spec.type).toBe('streamable-http');
    expect(spec.url).toBe('https://mcp.example.com/mcp');
  });

  test('MU-c a config with neither command nor url is refused and builds no spec', () => {
    const config = { args: ['--orphan'] };
    expect(classifyServerConfig(config)).toBe('invalid');
    const res = validateServerConfig('empty-tool', config);
    expect(res.ok).toBe(false);
    expect(res.transport).toBeNull();
    expect(res.errors.length).toBeGreaterThan(0);
    expect(buildTransportSpec(config, {})).toBeNull();
  });

  test('MU-d a config with both command and url is refused as ambiguous', () => {
    const config = { command: 'node', url: 'https://mcp.example.com/mcp' };
    expect(classifyServerConfig(config)).toBe('invalid');
    const res = validateServerConfig('both-tool', config);
    expect(res.ok).toBe(false);
    expect(res.transport).toBeNull();
    expect(res.errors.join(' ')).toMatch(/both|ambiguous/i);
    expect(buildTransportSpec(config, {})).toBeNull();
  });

  test('MU-e a non-http(s) url is refused', () => {
    for (const url of ['file:///tmp/server', 'ws://localhost:9000', 'not a url']) {
      const res = validateServerConfig('bad-url', { url });
      expect(res.ok).toBe(false);
      expect(res.transport).toBeNull();
    }
  });

  test('MU-f a url with embedded credentials is refused and the refusal never contains the credential', () => {
    const secret = 's3cr3t-value-123';
    const res = validateServerConfig('cred-url', { url: `https://user:${secret}@mcp.example.com/mcp` });
    expect(res.ok).toBe(false);
    expect(JSON.stringify(res)).not.toContain(secret);
  });

  test('MU-g http header placeholders expand from the supplied environment', () => {
    const config = {
      url: 'https://mcp.example.com/mcp',
      headers: { Authorization: 'Bearer ${MCP_TEST_TOKEN}' },
    };
    const spec = buildTransportSpec(config, { MCP_TEST_TOKEN: 'tok-abc' });
    expect(spec.type).toBe('streamable-http');
    expect(spec.headers.Authorization).toBe('Bearer tok-abc');
  });

  test('MU-h a missing header environment variable builds no spec and invents no value', () => {
    const config = {
      url: 'https://mcp.example.com/mcp',
      headers: { Authorization: 'Bearer ${MCP_MISSING_TOKEN}' },
    };
    expect(buildTransportSpec(config, {})).toBeNull();
  });

  test('MU-i one invalid entry in a grants-shaped map does not poison the valid servers', () => {
    const results = validateServerConfigs({
      'cmd-tool': { command: 'node', args: ['a.js'] },
      'url-tool': { url: 'https://mcp.example.com/mcp' },
      'broken-tool': {},
    });
    expect(results['cmd-tool'].ok).toBe(true);
    expect(results['cmd-tool'].transport).toBe('stdio');
    expect(results['url-tool'].ok).toBe(true);
    expect(results['url-tool'].transport).toBe('http');
    expect(results['broken-tool'].ok).toBe(false);
  });
});
