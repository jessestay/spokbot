# US-FW-055 — Recalled memory is wired into live agent generation

**Story:** As a person working with the Spokbot crew in Slack, I want each Bot's generation to actually receive its own recalled memory plus the shared user facts, and to store what it learns when a task completes, so that a fact I teach one Bot is visibly known to another Bot in its replies instead of memory existing only as an unused store.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-135-memory-injection-wiring.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-055.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-055.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/memory-injection-wiring.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/memoryInjection.js`
lands. The contract the tests pin:

- `buildMemoryInjection({ store, agentId, subject, query, maxChars })`
  returns `{ text, records }`: the requesting Bot's own recalled
  facts plus the shared user facts (US-FW-054), formatted as the
  delimited reference-data-only block, scope-marked records, and
  never another Bot's per-agent facts; an empty recall returns
  empty text and no records;
- `DEFAULT_SUBJECT` names the default user subject used when a
  caller does not name one, so teach and recall agree on scope;
- `appendMemoryContext(context, injection)` appends a non-empty
  injection block to a generation context unchanged otherwise —
  an empty injection returns the context exactly as given;
- `recordTaskMemory({ store, agentId, subject, source, text, extractor })`
  stores a completed task's extracted facts: ordinary candidates
  in the Bot's own scope, candidates marked `shared: true` in
  the shared scope (so another Bot's next injection contains
  them); an extractor failure surfaces instead of being
  swallowed, so a memory write failure is never silent.

**Background:** Persona campaign rows #37 and #38 (2026-11-29
07:20 run) both scored WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT
for the same root gap, confirmed again at the #38 rescore
(2026-11-29 17:20 run): per-Bot memory (utils/agentMemory.js)
and the shared user-facts scope (utils/sharedUserFacts.js,
US-FW-054) are real and tested at the store layer, but no code
outside those modules and their tests ever calls
buildMemoryContext or buildSharedFactsContext — memory is
never injected into a live agent's generation, and nothing
extracts facts when a task completes. A user therefore cannot
see any Bot actually know a taught fact in Slack. This story
is the wiring layer only: the stores, their scoping, dedupe,
supersession, provenance, and PII redaction are unchanged.

**Acceptance criteria:**

1. Given a Bot's own fact and a shared user fact for the subject, When that Bot builds its memory injection, Then the injection text contains both facts and is marked reference-data-only.
2. Given a fact stored only in another Bot's per-agent scope, When a Bot builds its memory injection, Then that other Bot's fact is not in the injection text or its records.
3. Given no recalled facts for a Bot and subject, When the Bot builds its memory injection, Then the injection text is empty and no block is appended to its generation context.
4. Given a generation context and a non-empty injection, When the injection is appended, Then the result contains the original context and the injection block, in that order.
5. Given a completed task whose extractor returns an ordinary candidate and a candidate marked shared, When the task's memory is recorded, Then the ordinary candidate is stored in the completing Bot's own scope and the shared candidate is stored in the shared scope.
6. Given a shared candidate recorded by one Bot on task completion, When a different Bot builds its memory injection for the same subject, Then the shared fact appears in that Bot's injection.
7. Given an extractor that throws, When a completed task's memory is recorded, Then the failure surfaces to the caller instead of being silently swallowed.
8. Given callers that omit the subject, When a fact is recorded and later injected under the default subject, Then the recorded fact is found by the injection.

## Tracking

- GitHub: `stories/US-FW-055-memory-injection-wiring.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
