# US-FW-054 — A small set of user facts is shared across all Bots

**Story:** As a person working with the Spokbot crew in Slack, I want a fact I teach one Bot about me to be known to every Bot through a small shared user-facts scope, so that I do not have to repeat the same facts to each Bot separately, the way a Grok Bot team shares what it knows about its user.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-134-shared-user-facts.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-054.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-054.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/shared-user-facts.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/sharedUserFacts.js`
lands. The contract the tests pin:

- `SHARED_AGENT_ID` names the one shared scope; shared facts
  are stored in the existing per-agent memory store
  (`utils/agentMemory.js`) under that scope, reusing its
  dedupe, supersession, provenance, and PII-redaction
  mechanics instead of a second store;
- `rememberSharedFact(store, { subject, fact, source, slot })`
  stores a fact in the shared scope;
- `recallSharedFacts(store, { subject, query, limit })`
  returns the shared scope's ACTIVE facts for the subject,
  for any requesting Bot;
- `recallForAgent(store, { agentId, subject, query, limit })`
  returns the requesting Bot's own facts plus the shared
  facts (each result marked with its scope) — and never
  another Bot's per-agent facts;
- `buildSharedFactsContext(store, { agentId, subject, query })`
  formats the merged recall as the same kind of delimited
  reference-data-only block per-agent memory uses.

**Background:** Persona campaign row #38 (2026-11-29 07:20
run) scored FAILS — a regression finding on a claimed 'have'
row ("A few user facts shared across all Bots"). Contract
probe confirmed in code: `utils/agentMemory.js` recall is
scoped per agent BY DESIGN — the durable-e2 suite's own
scoping test (US-E1.3) states other agents' records are
invisible, and no shared or global user-facts store exists
in `utils/` or `engine/`. A fact taught to one Bot is not
known to another through any layer. Per-Bot memory itself is
real and tested (row #37); the gap is only the shared scope.
This is also the Grok Bot parity surface: a team that shares
a user does not make the user re-teach every member.

**Acceptance criteria:**

1. Given a user fact stored in the shared scope by one Bot, When a different Bot recalls facts for the same subject, Then the shared fact is returned to that Bot.
2. Given a fact stored in one Bot's per-agent scope, When a different Bot recalls facts for the same subject, Then that per-agent fact is NOT returned — sharing happens only through the shared scope, never by leaking per-agent memory.
3. Given a shared fact that has been superseded by a newer shared fact for the same slot, When any Bot recalls shared facts, Then only the active successor is returned.
4. Given the same shared fact stored twice with different provenance, When the shared facts are listed, Then there is one record whose provenance carries both sources (the store's dedupe mechanics apply to the shared scope).
5. Given a shared fact containing an email address, When it is stored and recalled, Then the recalled text carries the redacted form, not the raw address (the store's PII minimization applies to the shared scope).
6. Given shared and per-agent facts for a subject, When a Bot builds its memory context, Then the context block contains the shared facts and the Bot's own facts, is marked reference-data-only, and contains no other Bot's per-agent facts.

Also linked (linkage lint, US-FW-007): `slack-agents/engine/tests/memory-teach-wiring.test.js`.

## Tracking

- GitHub: `stories/US-FW-054-shared-user-facts.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
