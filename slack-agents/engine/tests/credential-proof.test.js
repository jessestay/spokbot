// credential-proof.test.js — US-FW-122 (registry US-202):
// The credential proof rule: a credential change is done
// only on a live proof.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/credentialProof.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. On
// Dec 11, 2026 a camera account password was "verified" by
// length at every hop while one character was mangled, and
// every downstream login failed until a hash-verified reset
// plus one real sign-in proved the new value.
//
// The contract pinned here (all pure / fake data; no network):
//  - assessProof({ storedHash, formHash, liveAuth }) ->
//      { proven: true } ONLY when liveAuth === 'success' AND
//        storedHash === formHash;
//      { proven: false, reason: 'copies_only' } when no live
//        authentication was attempted, however well the copies
//        agree;
//      { proven: false, reason: 'auth_failed' } when the live
//        authentication failed, even when the hashes match;
//      { proven: false, reason: 'hash_mismatch' } when a live
//        success's stored hash does not match the submitted hash
//  - attemptGate({ failures, lastFailureAt, now, cooldownMs }) ->
//      { allowed: true } with zero failures or once the
//        cooldown has passed;
//      { allowed: false, retryAfter: lastFailureAt + cooldownMs }
//        while the cooldown is still running
'use strict';

const {
  assessProof,
  attemptGate,
} = require('../../utils/credentialProof');

const HASH = 'sha256:9f2c-equal-value-hash';
const OTHER_HASH = 'sha256:1111-different-value-hash';
const T0 = 1_700_000_000_000;
const COOLDOWN = 15 * 60 * 1000;

describe('credentialProof — a credential change is done only on a live proof (US-202)', () => {
  test('CP-a a live success with a matching hash proves the credential', () => {
    const res = assessProof({ storedHash: HASH, formHash: HASH, liveAuth: 'success' });
    expect(res).toEqual({ proven: true });
  });

  test('CP-b matching copies with no live authentication prove nothing', () => {
    const res = assessProof({ storedHash: HASH, formHash: HASH, liveAuth: 'not_attempted' });
    expect(res).toEqual({ proven: false, reason: 'copies_only' });
    const missing = assessProof({ storedHash: HASH, formHash: HASH });
    expect(missing).toEqual({ proven: false, reason: 'copies_only' });
  });

  test('CP-c a failed live authentication is not proof even when the hashes match', () => {
    const res = assessProof({ storedHash: HASH, formHash: HASH, liveAuth: 'failed' });
    expect(res).toEqual({ proven: false, reason: 'auth_failed' });
  });

  test('CP-d a live success whose stored hash differs from the submitted hash is not proof', () => {
    const res = assessProof({ storedHash: OTHER_HASH, formHash: HASH, liveAuth: 'success' });
    expect(res).toEqual({ proven: false, reason: 'hash_mismatch' });
  });

  test('CP-e zero failures is always allowed', () => {
    const res = attemptGate({ failures: 0, lastFailureAt: null, now: T0, cooldownMs: COOLDOWN });
    expect(res).toEqual({ allowed: true });
  });

  test('CP-f a failed proof blocks further attempts during the cooldown, naming the retry time', () => {
    const res = attemptGate({ failures: 1, lastFailureAt: T0, now: T0 + COOLDOWN - 1, cooldownMs: COOLDOWN });
    expect(res.allowed).toBe(false);
    expect(res.retryAfter).toBe(T0 + COOLDOWN);
  });

  test('CP-g attempts are allowed again once the cooldown has passed', () => {
    const atEnd = attemptGate({ failures: 1, lastFailureAt: T0, now: T0 + COOLDOWN, cooldownMs: COOLDOWN });
    expect(atEnd).toEqual({ allowed: true });
    const after = attemptGate({ failures: 3, lastFailureAt: T0, now: T0 + COOLDOWN + 1, cooldownMs: COOLDOWN });
    expect(after).toEqual({ allowed: true });
  });
});
