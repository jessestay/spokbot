// US-FW-207 (TDD) — the hands-side gate client: the fail-closed contract.
// A caller proceeds ONLY on an explicit allow from a reachable gate.
// Unreachable, timed-out, and decision-less answers are all refusals.
//
// Written tests-first from stories/US-FW-207-gate-client-fail-closed-postiz-wiring.md.
//
// Run: node --test hands/servers/worf-gate/tests/gateClient.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { WorfGateClient } = require('../src/gateClient');

const REQ = {
  requesterRole: 'cmo',
  dataRef: 'POSTIZ_LOCAL_TOKEN',
  dataClass: 'credentials',
  action: 'use-credential',
  purpose: 'run the crew tool',
  destination: 'internal',
};

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-client-'));
}

test('AC1: a reachable gate that allows lets the caller proceed', async () => {
  const dir = tmpDir();
  const client = new WorfGateClient({ auditPath: path.join(dir, 'audit.log'), timeoutMs: 8000 });
  const { proceed, decision } = await client.gateAllows(REQ);
  assert.equal(decision.decision, 'allow');
  assert.equal(proceed, true);
  await client.close();
});

test('AC2: a deny from the gate is a refusal, with the decision attached', async () => {
  const dir = tmpDir();
  // A test policy that denies credential use outright.
  const policyPath = path.join(dir, 'policy.json');
  fs.writeFileSync(policyPath, JSON.stringify({
    version: 'test-deny-1',
    classes: ['credentials'],
    ownerOnlyClasses: [],
    actions: ['use-credential'],
    knownRoles: ['cmo'],
    denyAll: true,
  }));
  const client = new WorfGateClient({
    auditPath: path.join(dir, 'audit.log'), policyPath, timeoutMs: 8000,
  });
  const { proceed, decision } = await client.gateAllows(REQ);
  assert.equal(proceed, false);
  assert.equal(decision.decision, 'deny');
  await client.close();
});

test('AC3: an unreachable gate (nonexistent server) is a refusal, never a proceed', async () => {
  const client = new WorfGateClient({
    serverPath: '/nonexistent/worf-gate/index.js', timeoutMs: 4000,
  });
  const { proceed, decision } = await client.gateAllows(REQ);
  assert.equal(proceed, false);
  assert.equal(decision.decision, 'deny');
  assert.equal(decision.reason, 'gate_unreachable');
  assert.equal(decision.failClosed, true);
  await client.close();
});

test('AC4: a gate that starts but never answers refuses on timeout', async () => {
  const dir = tmpDir();
  const silentServer = path.join(dir, 'silent.js');
  fs.writeFileSync(silentServer, "'use strict';\nsetInterval(() => {}, 1000);\n");
  const client = new WorfGateClient({ serverPath: silentServer, timeoutMs: 1500 });
  const started = Date.now();
  const { proceed, decision } = await client.gateAllows(REQ);
  assert.equal(proceed, false);
  assert.equal(decision.reason, 'gate_unreachable');
  assert.ok(Date.now() - started < 10000, 'the client gives up promptly instead of hanging');
  await client.close();
});

test('AC5: a malformed, decision-less answer is a refusal', async () => {
  const dir = tmpDir();
  // A stand-in "server" that speaks just enough stdio JSON-RPC to answer
  // initialize, then returns nonsense for the tool call.
  const fake = path.join(dir, 'fake.js');
  fs.writeFileSync(fake, `'use strict';
let buf = '';
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    if (msg.method === 'initialize') {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {
        protocolVersion: '2024-11-05', capabilities: {},
        serverInfo: { name: 'fake', version: '0' } } }) + '\\n');
    } else if (msg.method === 'tools/call') {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {
        content: [{ type: 'text', text: 'no decision here' }] } }) + '\\n');
    }
  }
});
`);
  const client = new WorfGateClient({ serverPath: fake, timeoutMs: 4000 });
  const { proceed, decision } = await client.gateAllows(REQ);
  assert.equal(proceed, false);
  assert.equal(decision.decision, 'deny');
  await client.close();
});
