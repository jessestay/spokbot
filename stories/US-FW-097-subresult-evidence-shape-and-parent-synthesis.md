# US-FW-097 — Sub-results carry their structured tool work, and an orchestrating parent synthesizes instead of re-executing

**Story:** As a Spokbot user waiting on a coordinated multi-agent job, I want a completed sub-agent's structured tool results to travel in its result to the coordinating parent, and the parent's generation to be instructed to synthesize over sub-work that already executed instead of re-executing it, so that the parent's orchestration evidence count reflects the specialists' real work and the delegated steps are performed once, by the specialist who was asked.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a sub-agent whose generation executed tools successfully, When its handleDelegation returns a completed result, Then the result carries the run's structured tool results (the same entries the generation returned, with their ok flags), not only a prose evidence string.
2. Given a completed sub-result returned by a real agent handler in the shape of criterion 1, When the parent counts orchestration evidence with countSubResultEvidence, Then the count equals the number of successful executions in those carried tool results.
3. Given a coordinating parent whose pre-generation sub-results contain at least one successful execution, When the parent calls its generation, Then the generation receives a positive orchestrationEvidenceCount AND its context instructs it that the delegated work has already been executed and it must not re-execute the delegated steps, only synthesize and report them.
4. Given a coordinating parent with no completed sub-work before generation, When it calls its generation, Then the count it passes is zero and its context carries no do-not-re-execute instruction — ordinary runs are unchanged.
5. Given a sub-agent whose generation failed, When its handleDelegation returns, Then it returns the shared delegation-failure shape exactly as before — no tool results are attached to a failed result to make it look like work.
6. Given any sub-result, When its evidence is counted, Then the caller's objects are not mutated (US-176's no-mutation rule is unchanged).

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-097.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-097.test-harness.mjs`.

`slack-agents/engine/features/us-177-subresult-evidence-shape.feature` (BDD) and `slack-agents/engine/tests/parent-orchestration-live-shape.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands. The contract the tests pin:

- Agent handlers that run generateWithTools (cmo is the probe-proven case; the contract is roster-wide for handlers returning completed results) include the generation's `toolResults` array in their returned result object, alongside the existing response/evidence fields.
- `agents/execPM.js` — when its counted pre-generation sub-work is positive, the context handed to generateWithTools carries an explicit synthesis instruction: the delegated steps have ALREADY been executed and the parent must NOT re-execute them. When the count is zero, no such instruction is added.
- `countSubResultEvidence` (utils/orchestrationEvidence.js) needs no change: it already counts the carried shape — this story fixes the shape's absence, which is why US-176's synthetic-shape tests passed while the live probe could not be judged.

**Background:** Gate 3 persona campaign, US-176 targeted probe (posted 2026-12-09, ts 1796840825.449209; scored in the 13:20 driver run as functional completion with the orchestration mechanism NOT live-judged). The 15:20 driver run's tests-first diagnosis read the staging poller log window and the framework code:

- Log timeline (phase3/poller-phase3.log lines 1643841–1643978): the CMO sub-delegation executed first; its only tool attempt was a vikunjaComment against an invented taskId 12345, which failed. No CMO fileWrite exists in the window. The single successful fileWrite of slice2/us176-probe.txt (line 1643970) belongs to the PARENT's own generateWithTools run (after the "[execPM] Delegation from Human" line 1643964), and finalize logged "execPM evidence basis: tool-receipts" — the parent rescued the deliverable by doing the delegated step itself.
- Defect A (code-proven, independent of this probe's arithmetic): NO agent handler returns its generation's toolResults in its result object — every handler (cmo, cco, cfo, cro, cto, cuxo, execPM, facebook, hr, jobcoach, lawyer) builds only a prose `evidence` string from them. So a real live sub-result can never satisfy countSubResultEvidence's input contract: US-176's unit tests used synthetic toolResults-bearing sub-results, a shape no live handler produces. Even a perfect sub-leg banks a count of zero.
- Defect B (this probe's arithmetic): the CMO leg banked zero successful executions (its one attempt failed), so the count of 0 was also correct for this run — the probe cannot distinguish the defects until Defect A is fixed and a sub-leg actually banks work.
- Defect C (duplication mechanism): the parent's generation context is the original imperative request verbatim, plus a "fold this real result into your reply" note when a sub-delegation completed. Nothing instructs the parent not to re-execute the delegated steps, and its full toolbox is attached — so re-execution (or rescue execution, as here) is the expected behavior whenever the parent judges the sub-work thin.

Scope guard: this story covers the sub-result return shape, the parent's synthesis instruction, and their tests only. It does not change countSubResultEvidence's counting rules, the US-168/US-167/US-176 gate and checkpoint behavior, the sub-leg's own tool choice (the CMO's vikunjaComment-to-invented-task attempt is a separate sub-leg quality matter), or any retry cap — and it does not re-post R-CEO-2 or re-run the probe. A fresh probe follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-097-subresult-evidence-shape-and-parent-synthesis.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
