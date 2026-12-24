// US-FW-204 (TDD) — postiz-local MCP server shape + role gate, over stdio.
//
// Written tests-first from the acceptance criteria in
// stories/US-FW-204-postiz-local-crew-tool.md. The REAL server
// (hands/servers/postiz-local/index.js) is spawned as a child process and
// driven over stdio JSON-RPC, the same method tests/xMcpProbe.test.mjs
// uses for x-mcp:
//
//   - fail-closed startup (AC11): no role, an unpermitted role, and a bad
//     role token each refuse to start, mirroring the finance server's
//     server-side gate;
//   - with a permitted role (CMO, the Social Media Agent) it serves as
//     "postiz-local" and lists exactly the six registered tools;
//   - a tool call with no POSTIZ_LOCAL_TOKEN in the environment returns an
//     error naming the missing token (AC2 at the MCP layer) — no network
//     call is possible without the token, so nothing here reaches the
//     instance.
//
// Prerequisite: the MCP SDK must be resolvable. In the deployed tree the
// server resolves @modelcontextprotocol/sdk from hands/node_modules
// (restored by npm ci in hands/); in a bare checkout the suite falls back
// to slack-agents/node_modules via NODE_PATH, which the spawn below sets.
// If neither exists, the prerequisite test names that plainly.
//
// Run: node --test hands/servers/postiz-local/tests/postizServer.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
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

const ROLE_ENV = {
  MACF_ROLE: 'CMO',
  MACF_ROLE_TOKEN: 'cmo-role-token',
  MACF_CMO_ROLE_TOKEN: 'cmo-role-token',
};

function startServer(extraEnv) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_PATH,
    ...extraEnv,
  };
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
        8000,
      );
      pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  return {
    request,
    exitPromise,
    stderr: () => stderr,
    stop: () => { try { child.kill('SIGKILL'); } catch { /* already gone */ } },
    async initialize() {
      const res = await request('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'postiz-local-probe', version: '0.1.0' },
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      return res;
    },
  };
}

test('prerequisite: the MCP SDK is resolvable from a repo node_modules', () => {
  assert.ok(
    NODE_PATH.length > 0,
    'no @modelcontextprotocol/sdk found — run npm ci in hands/ (deployed tree) ' +
      'or npm install in slack-agents/ (bare checkout)',
  );
  assert.ok(fs.existsSync(ENTRY), 'hands/servers/postiz-local/index.js missing');
});

test('AC11: startup refuses with no role at all', async () => {
  const s = startServer({});
  const code = await s.exitPromise;
  assert.equal(code, 2);
  assert.match(s.stderr(), /REFUSED/);
  assert.match(s.stderr(), /MACF_ROLE/);
});

test('AC11: startup refuses an unpermitted role (CEO is not in the default grant)', async () => {
  const s = startServer({
    MACF_ROLE: 'CEO',
    MACF_ROLE_TOKEN: 'ceo-role-token',
    MACF_CEO_ROLE_TOKEN: 'ceo-role-token',
  });
  const code = await s.exitPromise;
  assert.equal(code, 2);
  assert.match(s.stderr(), /REFUSED/);
});

test('AC11: startup refuses a permitted role with a wrong role token', async () => {
  const s = startServer({
    MACF_ROLE: 'CMO',
    MACF_ROLE_TOKEN: 'wrong-token',
    MACF_CMO_ROLE_TOKEN: 'cmo-role-token',
  });
  const code = await s.exitPromise;
  assert.equal(code, 2);
  assert.match(s.stderr(), /REFUSED/);
});

test('serves as postiz-local and lists exactly the seven registered tools in order', async () => {
  const s = startServer(ROLE_ENV);
  try {
    const init = await s.initialize();
    assert.equal(init.result.serverInfo.name, 'postiz-local');
    const list = await s.request('tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), [
      'postiz_list_channels',
      'postiz_list_groups',
      'postiz_list_posts',
      'postiz_get_post',
      'postiz_create_post',
      'postiz_upload_media',
      'postiz_delete_post',
    ]);
    const create = list.result.tools.find((t) => t.name === 'postiz_create_post');
    assert.ok(create.inputSchema.required.includes('integration_id'));
    assert.ok(create.inputSchema.required.includes('content'));
    const upload = list.result.tools.find((t) => t.name === 'postiz_upload_media');
    assert.ok(upload.inputSchema.required.includes('file_path'));
  } finally {
    s.stop();
  }
});

test('AC2: a tool call with no POSTIZ_LOCAL_TOKEN errors naming the missing token', async () => {
  const s = startServer(ROLE_ENV); // deliberately no POSTIZ_LOCAL_TOKEN
  try {
    await s.initialize();
    const res = await s.request('tools/call', {
      name: 'postiz_list_channels',
      arguments: {},
    });
    assert.equal(res.result.isError, true);
    const text = res.result.content.map((c) => c.text || '').join(' ');
    assert.match(text, /POSTIZ_LOCAL_TOKEN/);
  } finally {
    s.stop();
  }
});
