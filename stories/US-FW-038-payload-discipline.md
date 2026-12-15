# US-FW-038 — Directive payloads fit the local models' real budget: a token budget for tool schemas, with on-demand schema loading

**Story:** As the operator of a Spokbot instance, I want the
tool definitions attached to an agent turn to obey a token
budget — core tools attached in full, every other granted tool
listed in a compact index and loadable on demand — so that a
directive's first turn is small enough for the local models to
actually evaluate inside its leg budget, without deleting any
capability: every tool stays reachable, either by calling it
directly (dispatch always uses the full registry) or by loading
its full schema first via the `loadToolSchema` meta-tool.

**Difficulty:** 5 points.

**Acceptance criteria:**

1. Given tool definitions to attach to a turn, When their size is
   estimated, Then the token estimator produces the estimate the
   attachment decision uses.
2. Given an assembled payload that fits the budget, When tool
   definitions are attached, Then every tool is attached in full,
   with no behavior change.
3. Given a CTO-shaped payload (real CTO system prompt + native
   registry + a measured-size MCP set) that exceeds the budget,
   When the payload is shaped, Then the shaped payload estimate
   is ≤ 5,000 tokens, the core tools and the meta-tool are
   attached in full, and every toolbox tool is still named in the
   attached defs or the index.
4. Given a 250-tool toolbox, When the index degradation ladder is
   applied, Then the payload still fits at the name-only level
   and no tool is dropped.
5. Given a mocked-transport run in which the model loads a
   deferred tool's schema, When the next turn is assembled, Then
   that turn carries the tool's full definition and the tool
   really executes.
6. Given a deferred tool called directly without loading its
   schema first, When dispatch runs, Then the tool executes —
   dispatch is never gated by attachment.

**Tests:** `slack-agents/engine/tests/tool-budget.test.js`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-038.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-038.test-harness.mjs`.
(jest) — pins the shaping contract for
`slack-agents/utils/toolBudget.js` and its wiring in
`slack-agents/utils/anthropic.js` (`generateWithTools`): the
token estimator; full-attachment mode when the assembled payload
fits the budget (no behavior change); shaped mode for a
CTO-shaped payload (real CTO system prompt + native registry +
a measured-size MCP set), asserting the shaped payload estimate
is ≤ 5,000 tokens, the core tools and the meta-tool are attached
in full, and every toolbox tool is still named in the attached
defs or the index; the index degradation ladder (a 250-tool
toolbox still fits, name-only level, no tool dropped); and an
end-to-end mocked-transport run in which the model loads a
deferred tool's schema, the next turn carries that tool's full
definition, the tool really executes, and a second run proves a
deferred tool also executes when called directly without
loading (dispatch is never gated by attachment).

**Background:** Phase 1 slice 3 of the soak fix plan
(2026-11-21). Slice 2 measured the live directive payload at
8,194 tokens (Ollama journal, repeatedly) against budgets
derived from slice 1's ~4,500-token fixture, which contained
the native registry only. The delta is the MCP tool definitions
merged per run by `buildMcpToolDefs`: they carried a
call-count budget (8–24 calls) but no token budget, so a CTO
turn shipped the full JSON schemas of every discovered tool on
~18 granted servers. At the box's contended prompt-eval rate
(5.9–10.5 tok/s, slice 2 §3.2) one 8,194-token turn needs
780–1,390s and dies at the 900s leg budget; battery A
dead-lettered (attempt 1/6) after ~50 minutes with zero tool
executions. Halving the payload halves every one of those
numbers. The fix shapes the ATTACHMENT, never the registry:
`executeTool`/`executeMcpTool` dispatch and validation are
unchanged, role gates and MCP grant checks are unchanged, and
the #807 quality gate is unchanged (a `loadToolSchema` call is
harness plumbing and does not count as executed tool work).

## Tracking

- GitHub: `stories/US-FW-038-payload-discipline.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
