# US-FW-098 — Failed-only tool work reaches the evidence gate instead of bypassing it

**Story:** As a Spokbot user waiting on a coordinated multi-agent job, I want a local-route final answer to be judged by the evidence gate whenever the run banked no successful tool work of its own, even if it attempted tools that failed, so that verified sub-work can be the recorded basis for a parent's completion and a failed attempt alone can never make an unsupported answer look done.

**Difficulty:** 3 points.

**Acceptance criteria:**
1. Given an evidence-required local-route parent whose only own tool attempt failed and whose counted orchestration evidence is positive, When it produces its final text, Then the evidence gate judges the answer and allows it as `orchestration_work`, with that reason visible in the gate log.
2. Given an evidence-required local-route run whose only own tool attempt failed and which has no orchestration evidence, When it produces final text, Then it fails as `no_result` instead of finalizing on the failed attempt.
3. Given a local-route run with one failed tool attempt and at least one successful tool execution, When it produces final text, Then it completes on its own successful tool work exactly as before.
4. Given a non-evidence-required local-route run whose only own tool attempt failed but which was backed by injected memory records, When it produces final text, Then the gate judges it and preserves the US-136 `memory_answer` allowance.
5. Given a non-evidence-required local-route run whose only own tool attempt failed and which has neither injected memory nor orchestration evidence, When it produces final text, Then it fails as `no_result` under the local quality gate.
6. Given a non-local-route run whose only own tool attempt failed, When it produces final text, Then the local quality gate does not change its existing completion behavior.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-098.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-098.test-harness.mjs`.

`slack-agents/engine/features/us-178-failed-only-evidence-gate.feature` (BDD) and `slack-agents/engine/tests/failed-only-evidence-gate.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands. The contract the tests pin:

- In `utils/anthropic.js` `generateWithTools`, entry to the local-route text-answer gate keys on the number of SUCCESSFUL own tool executions (`result.ok === true`), not on the raw `toolResults.length`.
- The `toolWorkCount` handed to `decideTextOnlyAnswer` is that successful count, so failed attempts are never presented to the decision layer as tool work.
- `decideTextOnlyAnswer` itself needs no new decision rules: US-136 memory answers, US-168 evidence-required rejection, and US-176 orchestration work already decide every case once the caller actually reaches them.

**Background:** Gate 3 persona campaign, US-177 probe run 2 (posted 2026-12-09, ts 1796862183.798509; scored in the 21:20 driver run). The CMO sub-leg banked the real fileWrite, the parent did not re-execute it, and the assembled package posted — but US-176 still could not be live-judged. Code inspection found the structural reason: `generateWithTools` consulted `decideTextOnlyAnswer` only when `toolResults.length === 0`. The parent's own list held one FAILED vikunjaComment against an invented taskId, so the gate branch was never entered, no orchestration decision was made or logged, and the answer finalized without the evidence gate judging it at all. A failed-only list therefore bypasses both US-168 and US-176.

Scope guard: this story changes only which local-route final answers reach the existing evidence gate and what successful-work count the gate receives. It does not change the decision layer's rules, checkpoint assessment, cloud-route behavior, tool choice or invented-ID quality, retry caps, or package assembly — and it does not re-post R-CEO-2 or launch another probe. A fresh judging probe follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-098-failed-only-tool-work-reaches-evidence-gate.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
