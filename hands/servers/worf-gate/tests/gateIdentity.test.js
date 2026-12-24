// US-FW-208 (TDD) — requester identity at the gate: a claimed role is not
// proof. Pins the phase-1 mitigations from
// stories/US-FW-208-gate-requester-identity.md: unknown roles get nothing,
// a bare owner claim never unlocks an owner-only class, Worf's
// owner-directive allowance excludes forward and publish, and the audit
// carries the claimed identity so a spoof is visible in the record.
//
// Run: node --test hands/servers/worf-gate/tests/gateIdentity.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadPolicy, decide, createAuditor } = require('../src/gateCore');

const policy = loadPolicy();

function req(overrides = {}) {
  return {
    requesterRole: 'cmo',
    dataRef: 'SOME_REFERENCE',
    dataClass: 'credentials',
    action: 'use-credential',
    purpose: 'a stated purpose',
    destination: 'internal',
    ...overrides,
  };
}

test('AC1: an unknown role is denied even for public data', () => {
  const d = decide(req({ requesterRole: 'mallory', dataClass: 'public', action: 'read' }), policy);
  assert.equal(d.decision, 'deny');
  assert.equal(d.reason, 'unknown_role');
});

test('AC2: a bare owner claim never unlocks an owner-only class', () => {
  for (const dataClass of ['banking', 'tax-ids', 'health']) {
    for (const action of ['read', 'store', 'forward', 'publish', 'delete']) {
      const d = decide(req({ requesterRole: 'owner', dataClass, action }), policy);
      assert.equal(d.decision, 'escalate', `owner claim on ${dataClass}/${action} escalates`);
      assert.equal(d.reason, 'owner_only_class');
    }
  }
});

test('AC3: Worf under a flagged owner directive — read/store/delete allow, forward/publish escalate', () => {
  for (const action of ['read', 'store', 'delete']) {
    const d = decide(req({ requesterRole: 'worf', dataClass: 'banking', action, ownerDirective: true }), policy);
    assert.equal(d.decision, 'allow', `worf+flag ${action} allows`);
  }
  for (const action of ['forward', 'publish']) {
    const d = decide(req({
      requesterRole: 'worf', dataClass: 'banking', action, ownerDirective: true, destination: 'external',
    }), policy);
    assert.equal(d.decision, 'escalate', `worf+flag ${action} still escalates`);
  }
});

test('AC3: the owner-directive flag helps no other role', () => {
  const d = decide(req({ requesterRole: 'cmo', dataClass: 'banking', action: 'read', ownerDirective: true }), policy);
  assert.equal(d.decision, 'escalate');
});

test('AC4: the audit record carries the claimed role and the flag exactly as presented', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-id-'));
  const auditor = createAuditor({ path: path.join(dir, 'audit.log') });
  const request = req({ requesterRole: 'owner', dataClass: 'banking', action: 'read' });
  auditor.record(request, decide(request, policy));
  const entry = JSON.parse(fs.readFileSync(path.join(dir, 'audit.log'), 'utf8').trim());
  assert.equal(entry.requesterRole, 'owner');
  assert.equal(entry.ownerDirective, false);
  assert.equal(entry.decision, 'escalate');

  const flagged = req({ requesterRole: 'worf', dataClass: 'banking', action: 'read', ownerDirective: true });
  auditor.record(flagged, decide(flagged, policy));
  const lines = fs.readFileSync(path.join(dir, 'audit.log'), 'utf8').trim().split('\n');
  const entry2 = JSON.parse(lines[1]);
  assert.equal(entry2.requesterRole, 'worf');
  assert.equal(entry2.ownerDirective, true);
  assert.equal(entry2.decision, 'allow');
});
