// tests/worf-gate-client.test.js — US-FW-207: the crew-side gate client
// exhibits exactly the same fail-closed contract as the hands-side
// client (AC6): proceed only on an explicit allow from a reachable gate;
// deny, unreachable, and malformed answers are all refusals.
//
// Written tests-first from stories/US-FW-207-gate-client-fail-closed-postiz-wiring.md.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const { requestGateDecision, gateAllows } = require('../utils/worfGateClient');

const REQ = {
  requesterRole: 'cmo',
  dataRef: 'POSTIZ_LOCAL_TOKEN',
  dataClass: 'credentials',
  action: 'use-credential',
  purpose: 'run the crew tool',
  destination: 'internal',
};

function tmpAudit() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-client-jest-'));
  return path.join(dir, 'audit.log');
}

describe('US-FW-207 crew gate client (fail closed)', () => {
  test('AC1/AC6: a reachable gate that allows lets the caller proceed', async () => {
    const { proceed, decision } = await gateAllows(REQ, { auditPath: tmpAudit(), timeoutMs: 8000 });
    expect(decision.decision).toBe('allow');
    expect(proceed).toBe(true);
  }, 20000);

  test('AC2/AC6: a deny from the gate is a refusal', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-client-deny-'));
    const policyPath = path.join(dir, 'policy.json');
    fs.writeFileSync(policyPath, JSON.stringify({
      version: 'test-deny-1',
      classes: ['credentials'],
      ownerOnlyClasses: [],
      actions: ['use-credential'],
      knownRoles: ['cmo'],
      denyAll: true,
    }));
    const { proceed, decision } = await gateAllows(REQ, {
      auditPath: path.join(dir, 'audit.log'), policyPath, timeoutMs: 8000,
    });
    expect(proceed).toBe(false);
    expect(decision.decision).toBe('deny');
  }, 20000);

  test('AC3/AC6: an unreachable gate is a refusal, never a proceed', async () => {
    const decision = await requestGateDecision(REQ, {
      serverPath: '/nonexistent/worf-gate/index.js', timeoutMs: 4000,
    });
    expect(decision.decision).toBe('deny');
    expect(decision.reason).toBe('gate_unreachable');
    expect(decision.failClosed).toBe(true);
    const { proceed } = await gateAllows(REQ, {
      serverPath: '/nonexistent/worf-gate/index.js', timeoutMs: 4000,
    });
    expect(proceed).toBe(false);
  }, 20000);
});
