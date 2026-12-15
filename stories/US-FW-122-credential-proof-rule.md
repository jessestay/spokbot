# US-FW-122 — A credential change is done only on a live proof

**Story:** As a Spokbot owner, I want a credential change to count as done only when a live authentication against the real service succeeds with the stored value, so that a password that was mangled in transit is never reported as verified while every login with it fails.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-202-credential-proof.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-122.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-122.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/credential-proof.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/credentialProof.js`
lands. The contract the tests pin:

- `assessProof({ storedHash, formHash, liveAuth })` returns
  `{ proven: true }` ONLY when a live authentication against
  the real service succeeded with the stored value
  (`liveAuth === 'success'`) AND the stored value's hash
  matches the value that was submitted
  (`storedHash === formHash`).
- Comparing stored copies against each other — matching
  lengths, or matching hashes between a file and a form —
  with no live authentication (`liveAuth` is
  `'not_attempted'`, missing, or anything other than a live
  result) returns `{ proven: false, reason: 'copies_only' }`.
- A failed live authentication returns
  `{ proven: false, reason: 'auth_failed' }` even when the
  hashes match.
- A live success whose stored hash does not match the
  submitted hash returns
  `{ proven: false, reason: 'hash_mismatch' }` — the value
  that proved out is not the value that is stored.
- `attemptGate({ failures, lastFailureAt, now, cooldownMs })`
  returns `{ allowed: true }` when there have been zero
  failures, and after a failed proof it returns
  `{ allowed: false, retryAfter }` while the cooldown is
  still running, where `retryAfter` is the timestamp
  `lastFailureAt + cooldownMs`; once `now` reaches that
  timestamp it returns `{ allowed: true }` again. An
  account's "too many attempts" lockout is a scarce
  resource, so a failed proof spends the cooldown, not
  another attempt.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation changes and stores credentials for the
owner — camera accounts, service logins, vault entries —
and on Dec 11, 2026 a camera account password was
"verified" by length at every hop while one character was
mangled; every downstream login failed until a
hash-verified reset plus one real sign-in proved the new
value. Spokbot has no credential-proof rule at all today:
nothing in this tree distinguishes "two copies agree" from
"the stored value actually signs in", and nothing gates
retry attempts after a failed proof, so a crew agent could
burn an account's lockout budget proving nothing. This
story is only that proof-and-gate layer: the assessment
and the attempt gate. Performing the live authentication
itself and wiring the rule into credential workflows
follow in the same fix loop.

**Acceptance criteria:**

1. Given a stored hash and a submitted-form hash that match and a live authentication that succeeded with the stored value, When proof is assessed, Then the result is proven true.
2. Given matching stored and form hashes but no live authentication attempted, When proof is assessed, Then the result is not proven with the reason `copies_only` — copies agreeing with each other proves nothing.
3. Given matching stored and form hashes and a live authentication that failed, When proof is assessed, Then the result is not proven with the reason `auth_failed`.
4. Given a live authentication that succeeded but a stored hash that does not match the submitted hash, When proof is assessed, Then the result is not proven with the reason `hash_mismatch`.
5. Given no failed proof attempts, When the attempt gate is checked, Then further attempts are allowed.
6. Given a failed proof and a current time still inside the cooldown after that failure, When the attempt gate is checked, Then attempts are blocked and the gate names when a retry is allowed.
7. Given a failed proof and a current time at or past the end of the cooldown, When the attempt gate is checked, Then attempts are allowed again.

**Definition of Success:** A credential change in Spokbot is reported done only when the stored value has actually signed in to the real service and the stored hash matches the submitted hash; copy-against-copy checks report `copies_only`, failed sign-ins report `auth_failed`, and retries after a failure wait out a named cooldown instead of spending the account's lockout budget.

## Tracking

- GitHub: `stories/US-FW-122-credential-proof-rule.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
