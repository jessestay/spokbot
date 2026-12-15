# US-FW-140 — A delegation leg whose fixed context alone exceeds the payload budget fails fast and visibly instead of burning model-route timeouts

**Story:** As a Spokbot user waiting on a team deliverable, I want a delegated leg whose system prompt and context alone already exceed the tool-payload budget to be refused before any model call with a classified payload-over-budget failure, so that a leg that cannot possibly complete on the local model fails in seconds and is reported as a gap instead of silently burning two 300-second route timeouts and producing no artifact at all.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a toolbox and fixed text (system prompt plus context) whose estimated tokens plus the core tool definitions exceed the payload budget, When `createToolShaping` in `utils/toolBudget.js` shapes the attachment, Then the returned shaping reports `overBudget: true` and exposes the fixed-token count as `fixedTokens`, so the caller can act on the over-budget state instead of discovering it only in a log line.
2. Given the same over-budget shaping, When `generateWithTools` in `utils/anthropic.js` prepares the turn, Then it does not call the model at all and returns a failure with error class `payload_over_budget` (the classified-failure contract the delegation layer already honors), instead of sending a payload whose shaped estimate is above budget.
3. Given a toolbox whose full attachment exceeds the budget but whose fixed text plus core definitions fit, When shaping runs, Then the shaping reports `overBudget: false`, its estimate is at or under budget, and the turn proceeds shaped exactly as before (no regression to the US-FW-038 shaping contract).
4. Given a toolbox whose full attachment fits the budget, When shaping runs, Then it returns null (full mode) exactly as before.
5. Given a CMO-shaped or CCO-shaped delegation payload of the re-run 32 kind (fixed text enlarged by expert-lens context and memory injection, shaped estimate above budget), When the leg is invoked, Then it completes its failure handling in seconds — no model-route timeout is consumed — and the delegation surfaces as a failed leg the Exec PM package can report as a gap with the payload-over-budget reason.

## Tests

`slack-agents/engine/features/us-218-leg-payload-over-budget.feature` (BDD) and `slack-agents/engine/tests/tool-budget-over-budget.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/toolBudget.js` (shaping reports the over-budget state) and `utils/anthropic.js` (the caller refuses an over-budget turn before any model call).

- Scope guard: this story does not trim or rewrite any agent's system prompt, lens content, or memory injection, does not raise the payload budget or the model timeouts, and does not re-post R-CEO-2. Reducing the fixed context itself is a separate candidate item recorded in the driver log. The next R-CEO-2 re-run follows only after this fix verifies green in staging, and not in the same cycle as the staging copy lands.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 32 (scored FAIL on plan §2 in the 2026-12-15 05:20 driver run). The package assembled honestly — all three legs as gaps, nothing false shipped — but no draft existed. The production diagnosis (2026-12-15 07:20 driver run, from the staging poller log for the re-run 32 cycle) found the CMO and CCO legs never reached a tool call: each leg's full payload measured ~176,000 tokens, payload shaping engaged, and the shaped estimate was still 6,440 (CMO) / 6,420 (CCO) tokens against the 5,000 budget — the fixed text alone (system prompt + delegation context + expert-lens block + memory injection) plus the core definitions exceed the budget before any index text is added, a state `createToolShaping` currently returns silently as a normal shaped result (its level-4 truncation can only shrink the index, never the fixed text). The local gateway then timed out on both served smart routes at 300 seconds each (`litellm: all models failed for 'smart' … timeout of 300000ms exceeded`, twice per leg), the delegation returned a generic model failure, and neither leg wrote any artifact (their target files were untouched this run). The CRO leg, whose shaped estimate fit at 4,993, completed — proving the difference is the payload size, not the agents or the router.

Escape analysis (per Jesse's Dec 14 standing rule): the defect escaped because the US-FW-038 tool-budget suites pin shaping outcomes for payloads whose fixed text fits; no test carried a fixture whose fixed text alone exceeds the budget, so the over-budget shaped state was never asserted and the caller never had a signal to refuse the turn. This story's suite carries that fixture, so the new coverage fails against the pre-fix behavior and must pass after the fix.

## Tracking

- GitHub: `stories/US-FW-140-leg-payload-over-budget-fail-fast.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists.
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage.
