# US-FW-096 — A coordinating parent's generation and checkpoint count the sub-work it already executed

**Story:** As a Spokbot user waiting on a coordinated multi-agent job, I want the coordinating Bot's own generation and checkpoint to count the successful sub-work it executed before generating, so that a parent that has already done real work through its specialists can assemble and deliver the package instead of being rejected as evidence-free until the job is parked.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given completed sub-results whose own recorded tool work contains successful executions (a tool result with result.ok true, or a receipt with status ok), When the sub-results' evidence is counted, Then the count equals the number of successful executions across those sub-results.
2. Given sub-results that are incomplete, failed, or whose recorded tool work contains no successful execution, When their evidence is counted, Then the count is zero — a sub-agent's prose alone is never evidence.
3. Given an evidence-required (action) run on a local route whose own generation executed no tools but which carries a positive orchestration evidence count from sub-work executed before generation, When its text-only final answer is judged by the quality gate's decision layer, Then it is allowed with reason "orchestration_work" — assembling verified sub-work is the parent's deliverable.
4. Given an evidence-required run with an orchestration evidence count of zero or missing, When its text-only answer is judged, Then the US-168 "evidence_required" rejection is unchanged.
5. Given a text-only answer that is empty or carries an output schema, When it is judged with a positive orchestration evidence count, Then the pre-existing "empty" and "schema" decisions still win.
6. Given a terminal parent checkpoint in the exact re-run 17 shape — status done, a non-empty recorded response, its own tool results failed-only, and a recorded orchestration evidence count above zero — When the terminal outcome is assessed, Then the assessment is "evidence-backed" and the recorded outcome may be returned with no model call.
7. Given a terminal checkpoint with an orchestration evidence count of zero or missing and failed-only own tool results, When the terminal outcome is assessed, Then the assessment is "evidence-free" — US-167 behavior is unchanged for non-orchestrating runs.
8. Given any sub-results or checkpoint, When its orchestration evidence is counted or assessed, Then the caller's objects are not mutated.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-096.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-096.test-harness.mjs`.

`slack-agents/engine/features/us-176-parent-orchestration-evidence.feature` (BDD) and `slack-agents/engine/tests/parent-orchestration-evidence.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned contract lands. The contract the tests pin:

- `countSubResultEvidence(subResults)` and `hasSubResultEvidence(subResults)` in planned module `utils/orchestrationEvidence.js` — count successful executions carried by COMPLETED sub-results only: entries in a sub-result's `result.toolResults` (or its top-level `toolResults` / `receipts`) with `result.ok === true` or `status === 'ok'`. Incomplete/failed subs, prose-only subs, and malformed entries count zero. Never mutates its input.
- `decideTextOnlyAnswer({ ..., orchestrationWorkCount })` (utils/memoryAnswerGate.js) — one new optional input. A positive count allows a text-only answer with reason 'orchestration_work', checked after the empty/schema/tool_work decisions and before the evidenceRequired rejection (the parent's text assembles work that HAS executed — the US-168 rejection exists for answers with nothing behind them). A zero/missing/non-numeric count changes no US-136/US-168 decision.
- `hasCheckpointEvidence(checkpoint)` (utils/checkpointResumeGuard.js) — a checkpoint whose recorded `orchestrationEvidenceCount` is a positive number is evidence-backed on that basis alone, so a parent's terminal checkpoint stops reading evidence-free when its sub-work succeeded. All existing US-167 assessments are unchanged when the field is zero or missing.

The implementation step that follows this story wires: the coordinating agents (execPM first) compute the count from their pre-generation sub-results (explicit delegations US-FW-052 + team decomposition US-FW-079) via `countSubResultEvidence` and pass it into `generateWithTools` as `orchestrationEvidenceCount`; `generateWithTools` (utils/anthropic.js) passes it to the gate decision as `orchestrationWorkCount` and records it on every checkpoint it saves for that run, so the terminal assessment and the generation gate judge the same evidence.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 17 (2026-12-09, scored FAILS on execution in the 07:20 driver run): the directive dead-lettered FINAL after 6 lifetime attempts (no_result, Fix 5 notice posted) with no package, even though its decomposition DID run — Vikunja tasks 1808 (cmo) and 1809 (cco) were created and both sub-delegations executed. The 2026-12-09 (09:20) driver diagnosis read the run's actual checkpoints in the staging store:

- Sub-run checkpoints `…1796819031.119959:cmo` (done, toolResults [fileWrite ok]) and `…:cco` (done, toolResults [vikunjaComment ok]) are evidence-backed and were returned instantly on every parent retry ("checkpoint is terminal (done) — returning its recorded outcome, no model call").
- The parent checkpoint `…1796819031.119959` (execPM, done, step 6, 206-char response) carries toolResults of exactly ONE entry — a webFetch with ok false. Its successful work lives entirely in the sub-runs: execPM's handleDelegation executes the decomposition relay BEFORE its own `generateWithTools` call, so that work is recorded in the sub-runs' checkpoints and in the returned subResults, never in the parent's own toolResults.
- Consequences, both by construction: (a) the parent's generation gate (US-168 evidenceRequired, set because the directive text matches the action classification) sees zero successful executions on every attempt and rejects the parent's assembling text as no_result — the parent is the one agent whose job IS text assembly over sub-work, and it is the one agent the gate can never pass; (b) the parent's terminal checkpoint assesses evidence-free (US-167), and because its failed-only toolResults list is non-empty, US-168's plan is 'resume-history' rather than 'restart-clean', so every retry resumed the 10-message prose-plus-continuation history (steps 3, 4, 5 in the poller log) instead of starting clean or returning an outcome.
- The finalize layer already counts sub-result evidence for its own evidence contract (engine/directiveFinalize.js, subResultsForEvidence); the generation gate and the checkpoint assessment are the two judges that never heard about it. This story gives all three judges the same evidence, counted one way, in one module.

Scope guard: this story covers the evidence counting, the gate decision input, the checkpoint evidence field, and their wiring only. It does not change the US-168 action classification, the US-167 assessment for non-orchestrating runs, the US-165/US-168 resume plans, the retry/dead-letter caps, Fix 5's notice, or the US-169 receipts rule (the package receipts line still names only the caller-supplied ledger — orchestration evidence lets the parent DELIVER, it does not mint receipts) — and it does not re-post R-CEO-2. A re-post follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-096-parent-orchestration-evidence.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
