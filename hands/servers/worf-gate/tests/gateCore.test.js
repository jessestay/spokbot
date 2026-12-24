// US-FW-206 (TDD) — the Worf private-data gate core: the decision matrix,
// the sealed-output discipline, and the audit record.
//
// Written tests-first from the acceptance criteria in
// stories/US-FW-206-worf-private-data-gate.md. The gate never receives
// values: requests carry a reference name, a class, an action, a purpose,
// and a destination. Decisions and audit records carry metadata only.
//
// Run: node --test hands/servers/worf-gate/tests/gateCore.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadPolicy, decide, createAuditor, sanitizeRef } = require('../src/gateCore');

const policy = loadPolicy();
const CANARY = 'CANARY-SECRET-VALUE-7f3a9';

function req(overrides = {}) {
  return {
    requesterRole: 'cmo',
    dataRef: 'POSTIZ_LOCAL_TOKEN',
    dataClass: 'credentials',
    action: 'use-credential',
    purpose: 'publish the scheduled post through the crew tool',
    destination: 'internal',
    ...overrides,
  };
}

test('policy loads with the steward vocabulary', () => {
  assert.ok(policy.version, 'policy carries a version');
  for (const c of ['credentials', 'banking', 'tax-ids', 'health',
    'personal-identifiers', 'private-communications', 'business-confidential', 'public']) {
    assert.ok(policy.classes.includes(c), `class ${c} present`);
  }
  assert.deepEqual([...policy.ownerOnlyClasses].sort(), ['banking', 'health', 'tax-ids']);
  for (const a of ['read', 'store', 'forward', 'publish', 'use-credential', 'delete']) {
    assert.ok(policy.actions.includes(a), `action ${a} present`);
  }
});

test('AC1: decisions are deterministic — same request, same decision', () => {
  const a = decide(req(), policy);
  const b = decide(req(), policy);
  assert.equal(a.decision, b.decision);
  assert.equal(a.reason, b.reason);
  assert.equal(a.policyVersion, policy.version);
});

test('AC1/AC5: a known crew role may use a credential by reference', () => {
  const d = decide(req(), policy);
  assert.equal(d.decision, 'allow');
});

test('AC2: unknown role, class, or action denies (fail closed)', () => {
  assert.equal(decide(req({ requesterRole: 'nobody' }), policy).decision, 'deny');
  assert.equal(decide(req({ requesterRole: 'nobody' }), policy).reason, 'unknown_role');
  assert.equal(decide(req({ dataClass: 'diaries' }), policy).decision, 'deny');
  assert.equal(decide(req({ dataClass: 'diaries' }), policy).reason, 'unknown_class');
  assert.equal(decide(req({ action: 'teleport' }), policy).decision, 'deny');
  assert.equal(decide(req({ action: 'teleport' }), policy).reason, 'unknown_action');
});

test('AC3: a missing or empty purpose denies', () => {
  assert.equal(decide(req({ purpose: '' }), policy).decision, 'deny');
  assert.equal(decide(req({ purpose: '   ' }), policy).decision, 'deny');
  assert.equal(decide(req({ purpose: undefined }), policy).reason, 'missing_purpose');
});

test('AC4: owner-only classes escalate for crew roles', () => {
  for (const dataClass of ['banking', 'tax-ids', 'health']) {
    const d = decide(req({ dataClass, action: 'read' }), policy);
    assert.equal(d.decision, 'escalate', `${dataClass} escalates`);
    assert.equal(d.reason, 'owner_only_class');
  }
});

test('AC4: Worf may read owner-only data only under a flagged owner directive', () => {
  const d = decide(req({
    requesterRole: 'worf', dataClass: 'banking', action: 'read', ownerDirective: true,
  }), policy);
  assert.equal(d.decision, 'allow');
  const noFlag = decide(req({
    requesterRole: 'worf', dataClass: 'banking', action: 'read',
  }), policy);
  assert.equal(noFlag.decision, 'escalate');
});

test('AC5: credentials never publish or forward, for any role', () => {
  for (const requesterRole of ['cmo', 'worf', 'owner', 'ceo']) {
    assert.equal(decide(req({ requesterRole, action: 'publish' }), policy).decision, 'deny');
    assert.equal(decide(req({ requesterRole, action: 'forward', destination: 'external' }), policy).decision, 'deny');
  }
});

test('AC5: credential values are never read out through the gate', () => {
  assert.equal(decide(req({ action: 'read' }), policy).decision, 'deny');
  assert.equal(decide(req({ action: 'read' }), policy).reason, 'credential_values_stay_home');
});

test('AC5: storing a credential reference allows; deleting one escalates', () => {
  assert.equal(decide(req({ action: 'store' }), policy).decision, 'allow');
  assert.equal(decide(req({ action: 'delete' }), policy).decision, 'escalate');
});

test('AC6: private communications — publish denies, external forward redacts, internal flows allow', () => {
  const base = { dataClass: 'private-communications', dataRef: 'dm-thread-123' };
  assert.equal(decide(req({ ...base, action: 'publish' }), policy).decision, 'deny');
  const ext = decide(req({ ...base, action: 'forward', destination: 'external' }), policy);
  assert.equal(ext.decision, 'redact');
  assert.ok(Array.isArray(ext.redactFields) && ext.redactFields.length > 0);
  assert.equal(decide(req({ ...base, action: 'read' }), policy).decision, 'allow');
  assert.equal(decide(req({ ...base, action: 'forward', destination: 'internal' }), policy).decision, 'allow');
});

test('AC7: personal identifiers redact on the way out, allow inside the crew', () => {
  const base = { dataClass: 'personal-identifiers', dataRef: 'lead-list-q4' };
  const pub = decide(req({ ...base, action: 'publish', destination: 'public' }), policy);
  assert.equal(pub.decision, 'redact');
  assert.ok(pub.redactFields.includes('emails'));
  assert.equal(decide(req({ ...base, action: 'forward', destination: 'external' }), policy).decision, 'redact');
  assert.equal(decide(req({ ...base, action: 'read' }), policy).decision, 'allow');
});

test('AC8: business-confidential escalates on the way out, allows inside the crew', () => {
  const base = { dataClass: 'business-confidential', dataRef: 'client-plan-draft' };
  assert.equal(decide(req({ ...base, action: 'publish', destination: 'public' }), policy).decision, 'escalate');
  assert.equal(decide(req({ ...base, action: 'forward', destination: 'external' }), policy).decision, 'escalate');
  assert.equal(decide(req({ ...base, action: 'read' }), policy).decision, 'allow');
  assert.equal(decide(req({ ...base, action: 'delete' }), policy).decision, 'allow');
});

test('AC9: public data allows, with the not-private reason', () => {
  const d = decide(req({ dataClass: 'public', dataRef: 'blog-post-4252', action: 'publish', destination: 'public' }), policy);
  assert.equal(d.decision, 'allow');
  assert.equal(d.reason, 'not_private');
});

test('AC10: sanitizeRef keeps name-shaped references and masks the rest', () => {
  assert.equal(sanitizeRef('POSTIZ_LOCAL_TOKEN'), 'POSTIZ_LOCAL_TOKEN');
  assert.equal(sanitizeRef('dm-thread-123'), 'dm-thread-123');
  assert.equal(sanitizeRef('a value with spaces'), '[unstructured-ref]');
  assert.equal(sanitizeRef('x'.repeat(200)), '[unstructured-ref]');
  assert.equal(sanitizeRef(''), '[unstructured-ref]');
});

test('AC10/AC11: the audit record is metadata only — no purpose text, no planted values', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-audit-'));
  const auditPath = path.join(dir, 'audit.log');
  const auditor = createAuditor({ path: auditPath });
  const request = req({ purpose: `the purpose mentions ${CANARY} in free text`, value: CANARY });
  const decision = decide(request, policy);
  assert.ok(!JSON.stringify(decision).includes(CANARY), 'decision is sealed');
  assert.equal(auditor.record(request, decision), true);
  const raw = fs.readFileSync(auditPath, 'utf8');
  assert.ok(!raw.includes(CANARY), 'audit is sealed');
  const entry = JSON.parse(raw.trim());
  assert.equal(entry.requesterRole, 'cmo');
  assert.equal(entry.dataRef, 'POSTIZ_LOCAL_TOKEN');
  assert.equal(entry.dataClass, 'credentials');
  assert.equal(entry.decision, 'allow');
  assert.equal(entry.purposePresent, true);
  assert.ok(entry.ts, 'timestamp recorded');
});

test('AC10: an unstructured reference is masked in the audit, never echoed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-audit-'));
  const auditPath = path.join(dir, 'audit.log');
  const auditor = createAuditor({ path: auditPath });
  const request = req({ dataRef: `the actual secret is ${CANARY}` });
  const decision = decide(request, policy);
  assert.equal(auditor.record(request, decision), true);
  const raw = fs.readFileSync(auditPath, 'utf8');
  assert.ok(!raw.includes(CANARY));
  assert.equal(JSON.parse(raw.trim()).dataRef, '[unstructured-ref]');
});

test('AC10: readRecent returns the newest metadata entries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worf-gate-audit-'));
  const auditor = createAuditor({ path: path.join(dir, 'audit.log') });
  auditor.record(req(), decide(req(), policy));
  auditor.record(req({ action: 'publish' }), decide(req({ action: 'publish' }), policy));
  const recent = auditor.readRecent(10);
  assert.equal(recent.length, 2);
  assert.equal(recent[1].decision, 'deny');
});
