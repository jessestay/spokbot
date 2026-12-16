'use strict';
// Shared probe: spawns one MCP server EXACTLY as grants.json configures it
// (same command/args/env-substitution/cwd) through the real MCP SDK
// StdioClientTransport, runs initialize + tools/list, and reports the result.
//
// A test passes ONLY when the full client -> server path works end to end.
// Secrets are read from process.env (same resolution as production) and are
// never printed.

const fs = require('fs');
const path = require('path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

const SLACK_AGENTS = path.resolve(__dirname, '..', '..', '..', '..');
// Production entry points load slack-agents/.env (dotenv) before resolving
// server credentials; the probe must do the same or env-gated servers
// (e.g. figma's FIGMA_TOKEN) refuse to start in tests while working live.
try { require('dotenv').config({ path: path.join(SLACK_AGENTS, '.env') }); } catch { /* env already set */ }

// Grants resolution — the probe spawns servers from the OPERATOR'S live
// grants, never from a copy vendored into this tree: a framework-only
// checkout carries no live grants.json by design (US-FW-001 AC6;
// hands/grants.example.json is a shape sample, not a config), and a copied
// grants.json would rot against the instance's real one. Resolution
// order, first existing file wins:
//   1. MACF_GRANTS_PATH — the production override; utils/mcpTools.js
//      grantsFilePath() honors the same variable. Trusted even when the
//      file is missing, so a typo'd override fails naming its own path.
//   2. $SPOKBOT_INSTANCE_DIR/hands/grants.json — the US-FW-001 instance
//      convention (utils/instancePaths.js) when the env var names an
//      instance checkout.
//   3. This tree's hands/grants.json — an instance checkout's own layout
//      (e.g. ~/workspace/macf), where this tree IS the instance.
//   4. ../../../macf/hands/grants.json relative to this tree — this
//      workspace's layout (the live instance checkout beside
//      spokbot-build/), so a framework-tree run probes the live grants.
// HANDS_ROOT follows the resolved grants file: every live server spec
// uses cwd 'hands' and some use hands-relative args (servers/finance/…),
// and both mean the directory that owns the grants file.
function resolveGrantsFile() {
  if (process.env.MACF_GRANTS_PATH) return path.resolve(process.env.MACF_GRANTS_PATH);
  const candidates = [];
  if (process.env.SPOKBOT_INSTANCE_DIR) {
    candidates.push(path.join(path.resolve(process.env.SPOKBOT_INSTANCE_DIR), 'hands', 'grants.json'));
  }
  candidates.push(path.join(SLACK_AGENTS, '..', 'hands', 'grants.json'));
  candidates.push(path.resolve(SLACK_AGENTS, '..', '..', '..', 'macf', 'hands', 'grants.json'));
  for (const c of candidates) { if (fs.existsSync(c)) return c; }
  return candidates[0];
}
const GRANTS_FILE = resolveGrantsFile();
const HANDS_ROOT = path.dirname(GRANTS_FILE);

// When the grants come from another checkout (the instance tree), that
// checkout's slack-agents/.env is where the servers' credentials live —
// load it as a gap-filler (dotenv never overrides vars already set).
const GRANTS_TREE = path.resolve(HANDS_ROOT, '..');
if (GRANTS_TREE !== path.resolve(SLACK_AGENTS, '..')) {
  try { require('dotenv').config({ path: path.join(GRANTS_TREE, 'slack-agents', '.env') }); } catch { /* env already set */ }
}

function loadGrants() {
  return require(GRANTS_FILE);
}

function specFor(serverName) {
  const g = loadGrants();
  const spec = g.servers[serverName];
  if (!spec) throw new Error(`server "${serverName}" is not defined in grants.json`);
  return spec;
}

function rolesGranting(serverName) {
  const g = loadGrants();
  return Object.entries(g.roles)
    .filter(([, r]) => (r.servers || []).includes(serverName))
    .map(([role]) => role);
}

function resolveEnv(spec) {
  const env = { ...process.env };
  for (const [k, v] of Object.entries(spec.env || {})) {
    const resolved = String(v).replace(/\$\{([A-Z0-9_]+)\}/g, (_, varName) => {
      const val = process.env[varName];
      if (!val) throw new Error(`server needs env ${varName} — refusing to start with an empty credential`);
      return val;
    });
    env[k] = resolved;
  }
  return env;
}

// Spawns the server and lists its tools. Resolves to a result object — never
// throws — so jest assertions can report WHY the path is broken.
async function probeServer(serverName, { timeoutMs = 60000 } = {}) {
  const started = Date.now();
  const result = { server: serverName, ok: false, tools: [], error: null, ms: 0 };
  let transport = null;
  try {
    const spec = specFor(serverName);
    const env = resolveEnv(spec);
    const cwd = spec.cwd === 'hands' ? HANDS_ROOT : (spec.cwd || HANDS_ROOT);
    transport = new StdioClientTransport({
      command: spec.command || 'node',
      args: spec.args || [],
      env,
      cwd,
      stderr: 'pipe',
    });
    let stderrTail = '';
    if (transport.stderr) {
      transport.stderr.on('data', (d) => { stderrTail = String(d).slice(-500); });
    }
    const client = new Client({ name: 'macf-mcp-probe', version: '0.1.0' }, { capabilities: {} });
    await Promise.race([
      client.connect(transport),
      new Promise((_, rej) => setTimeout(
        () => rej(new Error(`initialize timed out after ${timeoutMs}ms`)), timeoutMs)),
    ]);
    const { tools } = await Promise.race([
      client.listTools(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('tools/list timed out after 30000ms')), 30000)),
    ]);
    result.ok = true;
    result.tools = tools.map((t) => t.name);
    await client.close().catch(() => {});
    if (!result.tools.length) {
      result.ok = false;
      result.error = 'server connected but exposed zero tools';
    }
  } catch (e) {
    result.error = String((e && e.message) || e).slice(0, 400);
  } finally {
    result.ms = Date.now() - started;
    try { transport && transport.close && transport.close(); } catch (e) { /* ignore */ }
  }
  return result;
}

module.exports = { loadGrants, specFor, rolesGranting, probeServer, HANDS_ROOT, GRANTS_FILE };
