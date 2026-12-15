# US-FW-080 — A generation step compacts its payload to budget and fails fast on an empty streak

**Story:** As a Spokbot user waiting on a multi-step job, I want each generation step to fit its payload to the local model's working budget and to fail that step honestly after repeated empty responses, so that a decomposed job finishes with a real or partial verified result in one attempt instead of burning all six lifetime attempts on empty rotations.

**Difficulty:** 8 points.

**Acceptance criteria:**
1. Given a step payload whose estimated size exceeds the step budget, When compaction runs, Then the returned payload estimates at or under the budget, non-core tool schemas are reduced to index entries before any message is touched, and the current instruction is never dropped.
2. Given a step payload already at or under the budget, When compaction runs, Then the payload is returned unchanged and marked not compacted.
3. Given a step that has returned empty responses consecutively below the exported streak cap, When the empty-streak decision runs, Then it returns "rotate" so the session rotation can try again.
4. Given a step that has reached the exported streak cap of consecutive empty responses, When the empty-streak decision runs, Then it returns "fail_step" instead of another rotation, and a structured step failure can be built from it that is marked not retryable, so the parent run can compose an honest or partial reply in the same attempt.
5. Given a non-empty response after empties, When the empty-streak decision runs, Then the streak is treated as reset and the decision is "rotate" (no failure is manufactured from stale empties).

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-080.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-080.test-harness.mjs`.

`slack-agents/engine/features/us-160-step-payload-budget.feature`
(BDD) and `slack-agents/engine/tests/step-payload-budget.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
planned module `slack-agents/utils/stepPayloadBudget.js` lands.
The contract the tests pin:

- `estimateStepPayloadTokens(payload)` — a deterministic size
  estimate over a step payload's messages and tool schemas, so
  budgets can be enforced without a tokenizer dependency.
- `compactStepPayload(payload, budgetTokens)` — returns
  `{ payload, compacted, droppedToolSchemas, truncatedMessages }`;
  reduces non-core tool schemas to index entries first, then
  truncates the oldest history/checkpoint messages; never drops
  the latest (current) instruction; a payload already within
  budget is returned unchanged with `compacted: false`.
- `emptyStreakDecision({ consecutiveEmpties })` — returns
  `'rotate'` below the exported `MAX_EMPTY_STREAK` cap and
  `'fail_step'` at or above it; a non-empty response resets the
  streak (the caller passes the current count).
- `buildStepFailure({ step, consecutiveEmpties })` — returns
  `{ ok: false, step, reason: 'empty_response_streak',
  retryable: false }`, the structured shape a parent run uses to
  finish honestly instead of requeueing the whole directive.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
re-run 4, scored FAILS on execution 2026-12-05 (23:20 driver
run). The US-FW-079 decomposition fired live — cro, cmo, and
cco sub-runs plus the Exec PM coordination pass all exist in
the staging poller log — but the directive dead-lettered FINAL
at 6 lifetime attempts (reason `no_result`, park ticket 1576)
with no substantive reply; the Fix 5 notice posted in-thread.
The comparison the scoring run required: re-run 3 (a single
Exec PM run, no decomposition) shows 8 poller-log lines and 5
empty-session rotations for its ts and completed in ~11
minutes; re-run 4 shows 150 log lines and 115 rotations for
its ts, with checkpoint resumes at steps 1–4 across four
sub-runs and 116 "empty response" lines in the log overall.
Decomposition multiplies the number of large-payload model
calls, each sub-run re-sends its system prompt, shaped tool
schemas, and checkpoint context, and an empty response is
answered only by rotating the session and retrying the same
oversized payload — so the per-call empty probability
compounds across steps and no step ever fails fast enough
for the parent to answer honestly. The local legs answer
small prompts fine (a controlled "PONG" probe returned in
~9s during re-run 4), so this is a payload-size and
empty-handling defect, not a gateway outage.

## Tracking

- GitHub: `stories/US-FW-080-step-payload-budget-and-empty-streak.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
