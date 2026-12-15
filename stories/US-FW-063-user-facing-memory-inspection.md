# US-FW-063 — A user can ask a Bot what it remembers and see its dated work log

**Story:** As a person working with the Spokbot crew in Slack, I want to ask a Bot what it remembers about me and see that Bot's dated work log, so that I can verify what the crew has actually learned about me instead of trusting that memory exists somewhere inside the system.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-143-memory-inspection.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-063.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-063.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/memory-inspection.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/memoryInspection.js`
lands. The contract the tests pin:

- `classifyMemoryInspectionRequest(text)` returns `facts`
  for a what-do-you-remember ask, `worklog` for a dated
  work-log ask, `both` when one message asks for both, and
  `null` for an ordinary task or question that is not a
  memory-inspection ask.
- `buildMemoryInspection({ store, agentId, subject })`
  returns `{ records, text }`: the Bot's own active facts
  plus the shared user facts, each record scope-marked
  `own` or `shared` and carrying its fact, its creation
  date, and its provenance source; the formatted text
  names each fact with its scope, date, and source.
- Another Bot's per-agent facts never appear in an
  inspection — only the inspected Bot's own scope and the
  shared scope are readable, exactly as in recall.
- Superseded records are excluded from the facts view
  (only the current version of a fact is what the Bot
  "remembers").
- `buildWorkLog({ store, agentId, subject })` returns
  `{ entries, text }`: the Bot's own records as dated
  entries, newest first, each entry carrying its date,
  fact, and source; superseded records appear in the
  work log marked `superseded`, so the log shows what
  changed, not only what is current.
- An empty memory produces an honest empty result: no
  records or entries, and text that says the Bot
  remembers nothing yet — never an invented fact.
- A missing store or a missing agent id is a caller
  error (TypeError), never a silently empty inspection.

**Background:** Persona campaign row #37 (per-Bot memory),
scored WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on
2026-11-29 and unchanged since. The memory mechanism is
real and tested: per-agent records with dates, dedupe,
supersession with lineage, provenance, and PII redaction
(durable-e1/e2 suites), the shared user-facts scope
(US-FW-054), injection into live generation (US-FW-055),
the record-side teach wiring, and the memory-answer gate
(US-FW-056) — the teach-one-Bot / ask-another-Bot chain
completed live on 2026-11-30 (row #38 PASS). What row
#37's full pass still requires, recorded in the campaign
log on 2026-11-30, is a user-facing inspection surface:
today no chat ask returns what a Bot remembers or its
dated work log; the store is visible only to code and
tests. This story is that surface's decision/formatting
layer only: classification of an inspection ask plus a
deterministic, store-backed rendering. Wiring the
classifier into the live intake/generation path is the
implementation step that follows the module, in the same
fix loop.

**Acceptance criteria:**

1. Given a message asking what a Bot remembers about the user, When the inspection classification is made, Then the request is classified `facts`, and an ordinary task message is classified `null`.
2. Given a Bot with active facts in its own scope and in the shared scope, When a memory inspection is built for that Bot, Then every returned record is scope-marked `own` or `shared` and carries its fact, creation date, and provenance source, and the formatted text names each fact with its scope, date, and source.
3. Given another Bot holds a per-agent fact on the same subject, When a memory inspection is built for the first Bot, Then the other Bot's per-agent fact appears in neither the records nor the formatted text.
4. Given a fact that was superseded by a newer version, When a memory inspection is built, Then only the current version appears in the facts view.
5. Given a Bot with several dated records, When its work log is built, Then the entries are ordered newest first and each entry carries its date, fact, and source.
6. Given a superseded record in a Bot's own scope, When its work log is built, Then that record appears as an entry marked `superseded`.
7. Given a Bot whose memory store is empty, When a memory inspection and a work log are built, Then both return no records or entries and their text states plainly that nothing is remembered yet, with no invented fact.
8. Given a missing store or a missing agent id, When a memory inspection is built, Then the call fails with a TypeError instead of returning a silently empty inspection.

## Tracking

- GitHub: `stories/US-FW-063-user-facing-memory-inspection.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
