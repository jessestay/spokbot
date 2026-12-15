// artifact-verification.test.js — US-FW-123 (registry US-203):
// Capability claims are verified against the deployed
// artifact, never the docs alone.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/artifactVerification.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. On
// Dec 11, 2026 a multi-day diagnosis and an owner errand were
// built on web documentation for a tool whose deployed version
// had none of the documented capability; reading the deployed
// artifact itself settled the question in minutes.
//
// The contract pinned here (all pure / fake data; no network):
//  - assessCapabilityClaim({ claim, docEvidence, artifactEvidence }) ->
//      'verified' ONLY when artifactEvidence exists AND its
//        artifactId matches the claim's artifactId;
//      'hypothesis' when documentation evidence is all that
//        supports the claim (including when artifact evidence
//        from a sibling artifact is offered instead);
//      'unsupported' when no usable evidence exists
//  - preflightPlan({ steps, assumptions }) ->
//      { ok: true } when every assumption names a read-only
//        check step in steps, ordered before its first
//        consuming step, with coversConsumer true;
//      { ok: false, unchecked: [names...] } otherwise, naming
//        each assumption with no valid preflight, in order
//      steps are { name, readOnly }; assumptions are
//        { name, checkStep, firstConsumingStep, coversConsumer }
'use strict';

const {
  assessCapabilityClaim,
  preflightPlan,
} = require('../../utils/artifactVerification');

const CLAIM = { statement: 'The bridge accepts a TOTP seed setting', artifactId: 'bridge-deployed-v2' };
const DOC = { source: 'vendor docs page', artifactId: 'bridge-deployed-v2' };
const ARTIFACT = { source: 'deployed code grep', artifactId: 'bridge-deployed-v2', version: '2.10.3' };
const SIBLING_ARTIFACT = { source: 'sibling rewrite code grep', artifactId: 'bridge-sibling-rewrite', version: '3.0.0' };

describe('artifactVerification — claims verified against the deployed artifact (US-203)', () => {
  test('AV-a matching artifact evidence verifies the claim', () => {
    const res = assessCapabilityClaim({ claim: CLAIM, docEvidence: DOC, artifactEvidence: ARTIFACT });
    expect(res).toBe('verified');
    const noDocs = assessCapabilityClaim({ claim: CLAIM, docEvidence: null, artifactEvidence: ARTIFACT });
    expect(noDocs).toBe('verified');
  });

  test('AV-b documentation alone grades the claim a hypothesis', () => {
    const res = assessCapabilityClaim({ claim: CLAIM, docEvidence: DOC, artifactEvidence: null });
    expect(res).toBe('hypothesis');
  });

  test('AV-c no evidence at all grades the claim unsupported', () => {
    const res = assessCapabilityClaim({ claim: CLAIM, docEvidence: null, artifactEvidence: null });
    expect(res).toBe('unsupported');
  });

  test('AV-d sibling-project artifact evidence does not verify; with docs it is a hypothesis', () => {
    const res = assessCapabilityClaim({ claim: CLAIM, docEvidence: DOC, artifactEvidence: SIBLING_ARTIFACT });
    expect(res).toBe('hypothesis');
  });

  test('AV-e sibling-project artifact evidence alone grades the claim unsupported', () => {
    const res = assessCapabilityClaim({ claim: CLAIM, docEvidence: null, artifactEvidence: SIBLING_ARTIFACT });
    expect(res).toBe('unsupported');
  });

  test('AV-f a plan whose assumptions all have a valid consumer-side preflight passes', () => {
    const res = preflightPlan({
      steps: [
        { name: 'grep-deployed-code', readOnly: true },
        { name: 'ask-owner-to-enroll', readOnly: false },
        { name: 'attempt-login', readOnly: false },
      ],
      assumptions: [
        { name: 'bridge reads the seed setting', checkStep: 'grep-deployed-code', firstConsumingStep: 'ask-owner-to-enroll', coversConsumer: true },
      ],
    });
    expect(res).toEqual({ ok: true });
  });

  test('AV-g an assumption naming no check step is unchecked', () => {
    const res = preflightPlan({
      steps: [{ name: 'attempt-login', readOnly: false }],
      assumptions: [
        { name: 'bridge reads the seed setting', checkStep: null, firstConsumingStep: 'attempt-login', coversConsumer: true },
      ],
    });
    expect(res.ok).toBe(false);
    expect(res.unchecked).toEqual(['bridge reads the seed setting']);
  });

  test('AV-h a check ordered at or after the first consuming step is unchecked', () => {
    const res = preflightPlan({
      steps: [
        { name: 'attempt-login', readOnly: false },
        { name: 'grep-deployed-code', readOnly: true },
      ],
      assumptions: [
        { name: 'bridge reads the seed setting', checkStep: 'grep-deployed-code', firstConsumingStep: 'attempt-login', coversConsumer: true },
      ],
    });
    expect(res.ok).toBe(false);
    expect(res.unchecked).toEqual(['bridge reads the seed setting']);
  });

  test('AV-i a shape-only check that does not cover the consumer side is unchecked', () => {
    const res = preflightPlan({
      steps: [
        { name: 'validate-seed-format', readOnly: true },
        { name: 'attempt-login', readOnly: false },
      ],
      assumptions: [
        { name: 'bridge reads the seed setting', checkStep: 'validate-seed-format', firstConsumingStep: 'attempt-login', coversConsumer: false },
      ],
    });
    expect(res.ok).toBe(false);
    expect(res.unchecked).toEqual(['bridge reads the seed setting']);
  });

  test('AV-j a named check step that is not read-only is unchecked', () => {
    const res = preflightPlan({
      steps: [
        { name: 'write-seed-and-grep', readOnly: false },
        { name: 'attempt-login', readOnly: false },
      ],
      assumptions: [
        { name: 'bridge reads the seed setting', checkStep: 'write-seed-and-grep', firstConsumingStep: 'attempt-login', coversConsumer: true },
      ],
    });
    expect(res.ok).toBe(false);
    expect(res.unchecked).toEqual(['bridge reads the seed setting']);
  });
});
