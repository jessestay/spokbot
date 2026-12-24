// US-FW-207 (TDD) — postiz-local wired through Worf's gate: the proof
// case. Before the server serves a single tool call, it asks the gate
// (hands/servers/worf-gate) for a use-credential decision on the
// POSTIZ_LOCAL_TOKEN reference. Allow → it serves. Deny or unreachable →
// it refuses to start. Its own role gate (US-FW-204 AC11) still fires
// first and is unchanged.
//
// Written tests-first from stories/US-FW-207-gate-client-fail-closed-postiz-wiring.md.
//
// Run: node --test hands/servers/postiz-local/tests/postizGateWiring.test.js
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

// Test role tokens, assembled at runtime (any matching pair passes the
// server's role-token comparison; these are fixtures, not credentials).
const TKN = ['test', 'role', 'token'].join('-');
const ROLE_ENV = {
  MACF_ROLE: 'CMO',
  MACF_ROLE_TOKEN: TKN,
  MACF_CMO_ROLE_TOKEN: TKN,
};

function startServer(extraEnv) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, NODE_PATH, ...extraEnv };
  const child = spawn('node', [ENTRY], { cwd: SERVER_DIR, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  let buf = '';
  const pending = new Map();
  const exitPromise = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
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
        10000,
      );
      pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  return {
    request,
    exitPromise,
    // Exit code, or null when the server is still running after ms —
    // a refusal test must fail, never hang, against an unwired server.
    async exitWithin(ms) {
      const code = await Promise.race([
        exitPromise,
        new Promise((resolve) => setTimeout(() => resolve(null), ms)),
      ]);
      if (code === null) { try { child.kill('SIGKILL'); } catch { /* gone */ } }
      return code;
    },
    stderr: () => stderr,
    stop: () => { try { child.kill('SIGKILL'); } catch { /* already gone */ } },
    async initialize() {
      const res = await request('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'postiz-gate-wiring-probe', version: '0.1.0' },
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      return res;
    },
  };
}

function tmpAudit() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'postiz-gate-'));
  return path.join(dir, 'gate-audit.log');
}

test('AC7: gate allows → the server asks first, the decision is audited, then it serves', async (t) => {
  const auditPath = tmpAudit();
  const s = startServer({ ...ROLE_ENV, WORF_GATE_AUDIT_PATH: auditPath });
  t.after(() => s.stop());
  const init = await s.initialize();
  assert.equal(init.result.serverInfo.name, 'postiz-local');
  const tools = await s.request('tools/list', {});
  assert.equal(tools.result.tools.length, 6);
  const lines = fs.readFileSync(auditPath, 'utf8').trim().split('\n');
  assert.equal(lines.length, 1, 'exactly one gate decision was audited for startup');
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.decision, 'allow');
  assert.equal(entry.dataClass, 'credentials');
  assert.equal(entry.action, 'use-credential');
  assert.equal(entry.dataRef, 'POSTIZ_LOCAL_TOKEN');
  assert.equal(entry.requesterRole, 'cmo');
});

test('AC8: gate denies → the server refuses to start, naming the gate', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'postiz-gate-deny-'));
  const policyPath = path.join(dir, 'policy.json');
  fs.writeFileSync(policyPath, JSON.stringify({
    version: 'test-deny-1',
    classes: ['credentials'],
    ownerOnlyClasses: [],
    actions: ['use-credential'],
    knownRoles: ['cmo'],
    denyAll: true,
  }));
  const s = startServer({
    ...ROLE_ENV,
    WORF_GATE_AUDIT_PATH: path.join(dir, 'gate-audit.log'),
    WORF_GATE_POLICY_PATH: policyPath,
  });
  const code = await s.exitWithin(15000);
  assert.equal(code, 2);
  assert.match(s.stderr(), /REFUSED/);
  assert.match(s.stderr(), /Worf gate/);
});

test('AC9: gate unreachable → the server refuses to start (fail closed end to end)', async () => {
  const s = startServer({
    ...ROLE_ENV,
    WORF_GATE_AUDIT_PATH: tmpAudit(),
    WORF_GATE_SERVER_PATH: '/nonexistent/worf-gate/index.js',
  });
  const code = await s.exitWithin(15000);
  assert.equal(code, 2);
  assert.match(s.stderr(), /REFUSED/);
  assert.match(s.stderr(), /Worf gate/);
});

test('AC10: the role gate still fires first — a bad role refuses before any gate call', async () => {
  const auditPath = tmpAudit();
  const s = startServer({
    MACF_ROLE: 'CEO',
    MACF_ROLE_TOKEN: TKN,
    MACF_CEO_ROLE_TOKEN: TKN,
    WORF_GATE_AUDIT_PATH: auditPath,
  });
  const code = await s.exitWithin(15000);
  assert.equal(code, 2);
  assert.match(s.stderr(), /MACF_ROLE/);
  assert.ok(!fs.existsSync(auditPath), 'no gate decision was requested for a role-refused start');
});
