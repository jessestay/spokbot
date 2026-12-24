// US-FW-206 (TDD) — the worf-gate MCP server over stdio: tool list, the
// decide round-trip, the policy tool, the audit write, and the
// audit-unavailable fail-closed path (AC12/AC13).
//
// Written tests-first from stories/US-FW-206-worf-private-data-gate.md.
// The REAL server (hands/servers/worf-gate/index.js) is spawned as a child
// process and driven over stdio JSON-RPC, the same method the postiz-local
// server suite uses.
//
// Run: node --test hands/servers/worf-gate/tests/gateServer.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SERVER_DIR = path.resolve(__dirname, '..');
const ENTRY = path.join(SERVER_DIR, 'index.js');
const FRAMEWORK_ROOT = path.resolve(SERVER_DIR, '..', '..', '..');
const SDK_CANDIDATES = [
  path.join(FRAMEWORK_ROOT, 'hands', 'node_modules'),
  path.join(FRAMEWORK_ROOT, 'slack-agents', 'node_modules'),
];
const NODE_PATH = SDK_CANDIDATES.filter((p) =>
  fs.existsSync(path.join(p, '@modelcontextprotocol', 'sdk')),
).join(path.delimiter);

function startServer(extraEnv) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, NODE_PATH, ...extraEnv };
  const child = spawn('node', [ENTRY], { cwd: SERVER_DIR, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  let buf = '';
  const pending = new Map();
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    }
  });
  let nextId = 1;
  function request(method, params) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`${method} timed out; stderr: ${stderr.slice(-300)}`)),
        8000,
      );
      pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  return {
    request,
    stderr: () => stderr,
    stop: () => { try { child.kill('SIGKILL'); } catch { /* already gone */ } },
    async initialize() {
      const res = await request('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'worf-gate-probe', version: '0.1.0' },
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      return res;
    },
    async callTool(name, args) {
      const res = await request('tools/call', { name, arguments: args });
      const text = res.result && res.result.content && res.result.content[0] && res.result.content[0].text;
      return JSON.parse(text);
    },
  };
}

function tmpAudit() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-srv-'));
  return path.join(dir, 'audit.log');
}

test('prerequisite: the MCP SDK is resolvable and the server entry exists', () => {
  assert.ok(NODE_PATH.length > 0, 'no @modelcontextprotocol/sdk found in hands/ or slack-agents/ node_modules');
  assert.ok(fs.existsSync(ENTRY), 'hands/servers/worf-gate/index.js missing');
});

test('AC13: the server serves as worf-gate with exactly the three tools', async (t) => {
  const s = startServer({ WORF_GATE_AUDIT_PATH: tmpAudit() });
  t.after(() => s.stop());
  const init = await s.initialize();
  assert.equal(init.result.serverInfo.name, 'worf-gate');
  const tools = await s.request('tools/list', {});
  const names = tools.result.tools.map((x) => x.name).sort();
  assert.deepEqual(names, ['worf_audit_recent', 'worf_decide', 'worf_policy']);
});

test('AC13: the policy tool answers from the same policy the decisions use', async (t) => {
  const s = startServer({ WORF_GATE_AUDIT_PATH: tmpAudit() });
  t.after(() => s.stop());
  await s.initialize();
  const pol = await s.callTool('worf_policy', {});
  assert.ok(pol.classes.includes('credentials'));
  assert.deepEqual([...pol.ownerOnlyClasses].sort(), ['banking', 'health', 'tax-ids']);
  assert.ok(pol.version);
});

test('AC1/AC10: a decide round-trip returns the decision and writes the audit', async (t) => {
  const auditPath = tmpAudit();
  const s = startServer({ WORF_GATE_AUDIT_PATH: auditPath });
  t.after(() => s.stop());
  await s.initialize();
  const d = await s.callTool('worf_decide', {
    requesterRole: 'cmo', dataRef: 'POSTIZ_LOCAL_TOKEN', dataClass: 'credentials',
    action: 'use-credential', purpose: 'run the crew tool', destination: 'internal',
  });
  assert.equal(d.decision, 'allow');
  const lines = fs.readFileSync(auditPath, 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.decision, 'allow');
  assert.equal(entry.dataRef, 'POSTIZ_LOCAL_TOKEN');
  const recent = await s.callTool('worf_audit_recent', { limit: 5 });
  assert.equal(recent.entries.length, 1);
  assert.equal(recent.entries[0].decision, 'allow');
});

test('AC12: an unwritable audit turns the decision into a deny naming the audit', async (t) => {
  // Parent path is a regular file: appending beneath it must fail.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-blocked-'));
  const blocker = path.join(dir, 'blocker');
  fs.writeFileSync(blocker, 'not a directory');
  const s = startServer({ WORF_GATE_AUDIT_PATH: path.join(blocker, 'audit.log') });
  t.after(() => s.stop());
  await s.initialize();
  const d = await s.callTool('worf_decide', {
    requesterRole: 'cmo', dataRef: 'POSTIZ_LOCAL_TOKEN', dataClass: 'credentials',
    action: 'use-credential', purpose: 'run the crew tool', destination: 'internal',
  });
  assert.equal(d.decision, 'deny');
  assert.equal(d.reason, 'audit_unavailable');
});
