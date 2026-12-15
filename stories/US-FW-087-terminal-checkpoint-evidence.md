# US-FW-087 — A terminal checkpoint with no evidence does not satisfy a retry

**Story:** As a Spokbot user waiting on a retried job, I want a terminal checkpoint whose recorded outcome carries no evidence to be re-executed instead of returned as the result, so that a retry makes a fresh attempt at the real work instead of deterministically repeating an empty outcome until the job is parked.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a terminal checkpoint (status done, cancelled, or permanently_dead) whose recorded response is non-empty and whose tool results contain at least one successful execution (a tool result with result.ok true, or a receipt with status ok), When the terminal outcome is assessed, Then the assessment is "evidence-backed" and the recorded outcome may be returned with no model call (the US-165 behavior is preserved for real work).
2. Given a terminal checkpoint whose recorded response is non-empty but whose tool results are empty, missing, or contain no successful execution, When the terminal outcome is assessed, Then the assessment is "evidence-free" and the recorded outcome must not be returned as the run's result.
3. Given a terminal checkpoint in the exact re-run 11 shape — status done, a non-empty recorded response, and a receipt summary stating no tool work completed because the attempt recorded no tool executions — When the terminal outcome is assessed, Then the assessment is "evidence-free".
4. Given a terminal checkpoint with no recorded response (empty, whitespace-only, or missing), When the terminal outcome is assessed, Then the assessment is "no-outcome", distinct from both evidence-backed and evidence-free.
5. Given a non-terminal checkpoint, When the terminal outcome is assessed, Then the assessment is "not-terminal" regardless of its tool results, so the existing US-165 resume shaping for running checkpoints is unchanged.
6. Given a checkpoint whose only tool results failed (every result has result.ok false, or every receipt has a non-ok status), When the terminal outcome is assessed, Then the assessment is "evidence-free" — failed executions are not evidence of completed work.
7. Given any checkpoint, When its evidence is assessed, Then the caller's checkpoint object is not mutated.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-087.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-087.test-harness.mjs`.

`slack-agents/engine/features/us-167-terminal-checkpoint-evidence.feature` (BDD) and `slack-agents/engine/tests/checkpoint-terminal-evidence.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned functions land in `slack-agents/utils/checkpointResumeGuard.js`. The contract the tests pin:

- `hasCheckpointEvidence(checkpoint)` — returns true iff the checkpoint's toolResults contain at least one successful execution: an entry with `result.ok === true` (the generateWithTools tool-result shape, the same signal anthropic.js already counts as an ok receipt) or an entry with `status === 'ok'` (the engine receipt shape). Failed-only, empty, missing, or malformed tool results return false. Never mutates the checkpoint.
- `assessTerminalOutcome(checkpoint)` — returns 'not-terminal' for a non-terminal checkpoint; for a terminal checkpoint returns 'no-outcome' when there is no non-empty recorded response, 'evidence-backed' when there is a recorded response and `hasCheckpointEvidence` is true, and 'evidence-free' when there is a recorded response and no evidence.
- The implementation step that follows this story (next driver run) wires `generateWithTools` (utils/anthropic.js) so that only an 'evidence-backed' terminal outcome is returned with no model call; an 'evidence-free' terminal checkpoint is re-executed (its history resumed through the existing US-165 shaping, with a continuation turn if it ends with an assistant message) instead of short-circuiting every retry.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 11 (2026-12-07, scored FAILS on execution in the 15:20 driver run): the directive dead-lettered FINAL as `no_evidence_after_3_retries` (attempts 6, park ticket 1697) without a single fresh model call on any retry. The poller log shows why: from the first retry onward every attempt logged "[generateWithTools] run directive:… checkpoint is terminal (done) — returning its recorded outcome, no model call" for the parent run and each sub-run, and every retry's receipt summary stated "no tool work completed — the attempt recorded no tool executions."

- Code: `utils/anthropic.js` (the US-165 terminal branch, ~lines 643-654) returns a terminal checkpoint's recorded response whenever the response string is non-empty. It never looks at the checkpoint's tool results, so a terminal checkpoint recorded from an attempt that executed no tools — or no successful tools — satisfies every later retry with the same evidence-free outcome. The retry loop, the dead-letter cap, and Fix 5's visible notice all worked as designed; the checkpoint short-circuit is what made success impossible on retry.
- This is a US-165 interaction defect, not a repeal of US-165: a terminal checkpoint that records real, receipt-backed work should still be returned without burning another model call. The missing distinction is evidence: `checkpointStore` records `toolResults` on every checkpoint, and `generateWithTools` already defines the ok signal (`result.ok === true`) when it counts ok receipts elsewhere in the same file.
- Fixtures: the TDD suite builds the re-run 11 shape from the 15:20 scoring entry's exact log facts (terminal done status, non-empty recorded response, zero tool executions) plus the two tool-result shapes the codebase actually stores (generateWithTools `{ tool, result: { ok } }` and engine receipts `{ tool, status }`).

Scope guard: this story covers the evidence assessment and its wiring into the terminal-checkpoint branch only. It does not change the US-165 resume shaping for non-terminal checkpoints, chatTurn's leg rotation, the retry/dead-letter caps, or Fix 5's notice, and it does not re-post R-CEO-2 — re-run 12 follows only after this fix lands and verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-087-terminal-checkpoint-evidence.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
