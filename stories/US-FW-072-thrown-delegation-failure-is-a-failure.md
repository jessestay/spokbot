# US-FW-072 — A thrown delegation failure is a failure, never a validated completion

**Story:** As a Spokbot user, I want a delegation whose generation throws to enter the retry/dead-letter machinery like any other failure, so that I never see a generation-failure message posted as if it were the crew's completed answer, and never get promised a retry that was not queued.

**Difficulty:** 3 points.

**Tests:** `slack-agents/engine/features/us-152-thrown-delegation-failure.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-072.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-072.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/directive-thrown-failure.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
finalize gate and the execPM catch alignment land. The contract the
tests pin:

- `finalizeDelegation` judges the EFFECTIVE result (poller shape or
  workflow-nested shape): `completed === false` or `ok === false`
  is a failure — the failure text is never posted as a validated
  reply, the claim is never marked completed, and the failure goes
  through `recordRetryFailure` (retry queue, then dead-letter at the
  lifetime cap, with the visible dead-letter notice on a final death).
- An explicit roadblock result (`roadblock: true`) is NOT this
  failure: it is a deliberate capability-escalation signal and keeps
  its existing handling.
- execPM's generation-throw catch returns the shared
  `delegationFailure` contract (completed:false, ok:false,
  response:null) instead of hand-rolled failure prose — no agent's
  failure text can promise "will retry on next tick" when no retry
  was queued by the agent itself; retrying is the finalize
  machinery's job, and its record is the only promise.

**Background:** Persona campaign scenario R-CEO-1 (Gate 3, scored
2026-12-02): the Exec PM's generation threw (staging gateway
unreachable, no failover key), its catch returned
`{completed:false, response:"…response generation failed… will
retry on next tick."}`, and the poller posted that text as a
validated reply and marked the claim completed — no retry was ever
queued. The returned-failure path (`genOk === false`) was already
protected by `delegationFailure`; thrown errors bypassed it because
finalize never checked `completed`/`ok` on a result carrying a
non-empty response string plus an evidence string (which satisfied
the evidence gate). Defect 1 from the same scoring run (the staging
gateway's lost DB connection) is a separate queued item; this story
is defect 2 only.

**Acceptance criteria:**

1. Given a delegation result with completed false and a non-empty failure-text response, When finalizeDelegation runs, Then the failure text is not posted, the claim is not completed, and a retry failure is recorded.
2. Given a workflow-nested delegation result whose step result has completed false, When finalizeDelegation runs, Then the same failure handling applies to the effective result.
3. Given a delegation result with ok false and no completed flag, When finalizeDelegation runs, Then it is treated as a failure, not a completion.
4. Given a thrown-failure result on the final lifetime attempt, When finalizeDelegation runs, Then it dead-letters final and the visible failure notice is posted instead of the failure text.
5. Given an explicit roadblock result, When finalizeDelegation runs, Then it is not recorded as a thrown-failure retry (existing roadblock handling is unchanged).
6. Given execPM's generation layer throws, When its delegation handler catches the error, Then the returned result is the shared delegationFailure contract: completed false, ok false, and response null — containing no retry promise.
7. Given a normal completed result with a real body and evidence, When finalizeDelegation runs, Then it still finalizes and posts (no false rejections).

## Tracking

- GitHub: `stories/US-FW-072-thrown-delegation-failure-is-a-failure.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
