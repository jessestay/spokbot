# US-FW-100 — A parent with banked sub-work generates synthesis-only, with no tools to re-execute with

**Story:** As a Spokbot user waiting on a coordinated multi-agent job, I want a coordinating parent whose sub-agents have already banked successful work to generate its reply with no tools attached, so that the delegated steps are performed exactly once by the specialist who was asked, and the parent's evidence basis is the sub-work itself instead of its own duplicate execution.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a `generateWithTools` call with `synthesisOnly: true`, When the model attempts a tool call during that generation, Then no tool is executed (no tool results are banked and no tool side effect occurs) and the generation completes on its text.
2. Given a `generateWithTools` call with `synthesisOnly: true` and a positive `orchestrationEvidenceCount`, When the generation finishes text-only, Then the quality gate allows it with reason `orchestration_work` and logs that basis — the parent's own (absent) tool work cannot mask it.
3. Given a coordinating parent (execPM) whose counted pre-generation sub-work is positive, When it calls its generation, Then it passes `synthesisOnly: true` together with the positive `orchestrationEvidenceCount` and the existing synthesis instruction.
4. Given a coordinating parent with no banked sub-work, When it calls its generation, Then it does not pass `synthesisOnly` (ordinary tool-enabled generation is unchanged).
5. Given a `generateWithTools` call without `synthesisOnly`, When the model attempts a tool call, Then tools execute exactly as before — no behavior change for ordinary runs.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-100.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-100.test-harness.mjs`.

`slack-agents/engine/features/us-180-synthesis-only-parent.feature` (BDD) and `slack-agents/engine/tests/synthesis-only-gwt.test.js` + `synthesis-only-execpm.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands. The contract the tests pin:

- `utils/anthropic.js` `generateWithTools` accepts a `synthesisOnly` option: when true, no tools are attached/offered to the model and any tool call the model attempts is not executed; the run's tool results stay empty.
- `agents/execPM.js` passes `synthesisOnly: true` to its generation exactly when its US-176 counted pre-generation sub-work (`orchestrationEvidenceCount`) is positive.

**Background:** Gate 3 persona campaign, US-179 judging probe (posted 2026-12-10, ts 1796898251.412999; scored FAIL on the full criterion in the 05:20 driver run). Tests-first diagnosis in the 07:20 driver run, from the staging poller log (`soak/phase3/poller-phase3.log` lines 1656783–1656834) and the framework code:

- The CMO sub-leg DID run pre-generation: the `[delegation] Chain [execPM] → cmo` line and the CMO's successful fileWrite (line 1656820) both precede the `[execPM] Delegation from Human` log line, which execPM prints only after its explicit-delegation and decomposition steps. So US-177's counted path was live: staging execPM carries the count (lines 466–469) and the synthesis note (lines 471–472), and the count for this probe was 1.
- The parent then executed the same fileWrite itself (line 1656829) inside its own generation. The US-177 synthesis instruction is advisory prose only: `generateWithTools` has no tool-suppression option, the parent's full core toolbox (fileWrite included, per Gate 1 Fix 3) stays attached, and the original imperative request stays in context — a local model given the instruction, the tools, and a "do not" note still does the step.
- The masking is structural, not incidental: `decideTextOnlyAnswer` checks the parent's own successful tool work BEFORE `orchestration_work`, so the moment the parent re-executes, its own receipts legitimately satisfy the generation gate and finalize (`execPM evidence basis: tool-receipts`, line 1656833), and neither US-176's gate basis nor US-179's `sub-result-work` finalize basis can ever be live-judged. The grep count for "allowed as orchestration_work" in the whole poller log remains 1 (the US-178 probe, where the parent's own attempt happened to fail).

Scope guard: this story changes only the parent's generation shape when sub-work is already banked (tool suppression for that one generation) and execPM's passing of the flag. It does not change the US-176 counter, the US-177 sub-result shape or synthesis instruction, the gate's decision order, finalize, postconditions, retry caps, or any sub-agent's own tool access — and it does not re-post R-CEO-2 or launch another probe. A fresh judging probe follows only after this fix verifies green in staging.

Also linked (linkage lint, US-FW-007): `slack-agents/engine/tests/synthesis-only-execpm.test.js`.

## Tracking

- GitHub: `stories/US-FW-100-synthesis-only-parent-generation.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
