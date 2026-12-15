# US-FW-056 — An answer drawn from recalled memory is not rejected as no work

**Story:** As a person working with the Spokbot crew in Slack, I want a Bot's answer that is drawn from the memory facts injected into its generation to count as a completed answer instead of being rejected for having no tool executions, so that a question like "what is the user's favorite status color?" can actually be answered from what the crew was taught.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-136-memory-answers-quality-gate.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-056.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-056.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/memory-answer-gate.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/memoryAnswerGate.js`
lands. The contract the tests pin:

- `decideTextOnlyAnswer({ isLocalRoute, toolWorkCount, memoryRecordCount, hasOutputSchema, text })`
  returns a decision object `{ allow, reason }` for a final
  text answer that executed no tools of its own:
  - a local-route answer backed by at least one injected
    memory record is allowed, with reason `memory_answer`;
  - a local-route answer with no tool work and no injected
    memory is still rejected, with reason `no_result` — the
    #807 Phase 1 quality gate's protection is unchanged for
    answers with nothing behind them;
  - executed tool work is allowed with reason `tool_work`
    (the gate was never engaged for those runs);
  - a non-local route is allowed with reason `not_local`
    (the gate applies to local routes only, as today);
  - a run carrying an output schema defers to the schema
    path with reason `schema` — a memory answer never
    substitutes for a schema-valid deliverable;
  - empty or whitespace-only text is never allowed, with
    reason `empty`, whatever stands behind it;
  - a missing or non-numeric memory record count counts as
    zero records, never as backing.

**Background:** Persona campaign rows #37/#38, live
teach/ask exercise (2026-11-29 23:20 – 2026-11-30 01:20
runs). The teach half worked end to end: a CTO directive's
taught fact ("the user's favorite status color is teal")
was recorded in the shared scope by the finalize hook, and
US-FW-055 wired the recalled facts into every Bot's
generation context. But the ask — a Lawyer directive asking
exactly that color question — dead-lettered FINAL after 6
lifetime attempts (reason `empty_response`), and its thread
holds only the directive and the Fix 5 failure notice. The
poller log shows why: the #807 Phase 1 quality gate in
`utils/anthropic.js` (`generateWithTools`) rejects ANY
local-route final answer with zero executed tool work as
`no_result` — "no executed tool work to verify" — regardless
of the memory injected into that generation. A pure recall
question has no tool work by design, so a memory-backed
answer can never survive the gate in staging's local-first
profile. The gate's purpose (a local model must not pass
off an unverifiable bare answer as completed work) stands;
the defect is that it cannot tell a bare answer from one
backed by injected, provenance-carrying memory records.
This story is the decision layer only: `generateWithTools`
consults it where the gate fires today, passing the run's
injected memory record count; reply grounding in finalize
is unchanged and still judges the posted text.

**Acceptance criteria:**

1. Given a local-route run whose generation received at least one injected memory record and which produced a non-empty text answer with no tool executions, When the text-only answer decision is made, Then the answer is allowed with reason `memory_answer`.
2. Given a local-route run with no tool executions and no injected memory records, When the text-only answer decision is made, Then the answer is rejected with reason `no_result`, exactly as the #807 quality gate behaves today.
3. Given a run that executed tool work, When the text-only answer decision is made, Then the answer is allowed with reason `tool_work`.
4. Given a non-local route with no tool executions and no injected memory, When the text-only answer decision is made, Then the answer is allowed with reason `not_local`.
5. Given a run carrying an output schema, When the text-only answer decision is made, Then the decision defers to the schema path with reason `schema`, whatever the memory record count.
6. Given empty or whitespace-only answer text, When the text-only answer decision is made, Then the answer is never allowed and the reason is `empty`, even when injected memory records exist.
7. Given a memory record count that is missing or not a number, When the text-only answer decision is made for a local route with no tool work, Then the count is treated as zero and the answer is rejected with reason `no_result`.

## Tracking

- GitHub: `stories/US-FW-056-memory-answers-pass-quality-gate.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
