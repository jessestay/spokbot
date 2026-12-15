# US-FW-118 — Relationship memory carries the provenance of every fact

**Story:** As the owner of a Spokbot crew that keeps notes on the people and groups in my life, I want every remembered fact to carry where it came from and to be fully removable on my instruction, so that the crew can always answer "how do you know that?" and a fact I tell it to forget is actually gone.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-198-relationship-memory.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-118.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-118.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/relationship-memory.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/relationshipMemory.js`
lands. The contract the tests pin:

- The store is a plain object the module manages as a map
  of person id to that person's fact records; callers
  start from `{}` and never edit records directly.
- `recordFact(store, personId, fact, source)` appends a
  fact and returns `{ ok: true, fact }`, where the stored
  fact carries a module-assigned `id`, the fact's `key`
  (its topic) and `text`, the `source` verbatim, and
  `status: 'active'`. `source` is a required object
  carrying at least a `description` (who said it, in what
  context) and a `date` (when). A fact with no source, or
  a source missing either field, is rejected with
  `{ ok: false, reason: 'missing_source' }` and nothing
  is stored.
- A new fact whose `key` matches an existing active fact
  for the same person but whose `text` differs
  contradicts it: the older fact is marked
  `status: 'superseded'` with `supersededByFactId`
  pointing at the newer fact, and the newer fact carries
  `supersedesFactId` pointing back. Nothing is ever
  silently overwritten.
- `explainFact(store, personId, factId)` returns the
  fact's full provenance chain — the stored fact with its
  `source`, its `supersedesFactId`, and its
  `supersededByFactId` — or `null` when no such fact
  exists for that person.
- `applyForget(store, personId, matcher)` removes every
  fact of that person's that matches the owner's forget
  instruction — `matcher` is a case-insensitive string
  matched against fact `key` and `text`, or a predicate
  function — including superseded copies, and returns how
  many facts were removed. Forgetting is total for the
  matched facts: after the call, no matching fact remains
  anywhere in that person's record, and other people's
  records are untouched.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation keeps a
relationship record for the owner — a page per person and
per group — where facts are consolidated with their
provenance, corrections replace earlier claims through an
auditable chain rather than silent edits, and a fact the
owner asks to forget is removed from the record and its
copies. Spokbot's crew has agent memory for its own work,
but no relationship memory with this contract: nothing in
this tree requires a source before a fact about a person
is stored, nothing can explain how a fact is known,
nothing marks a contradicted fact as superseded instead
of overwriting it, and nothing proves a forget
instruction removed every copy. This story is only that
memory contract, as pure functions over a fake store;
wiring it to the crew's durable memory follows separately.

**Acceptance criteria:**

1. Given a fact and a source carrying a description and a date, When the fact is recorded for a person, Then it is stored with its provenance attached and returned as an active fact with an id.
2. Given a fact with no source, or a source missing its description or its date, When recording is attempted, Then it is rejected and nothing is stored for that person.
3. Given a stored fact, When the crew is asked to explain it, Then the explanation returns the fact with its full provenance: the source, and the supersession pointers in both directions where they exist.
4. Given a fact id that does not exist for the person, When the crew is asked to explain it, Then the result is null rather than an invented provenance.
5. Given an active fact and a new fact with the same key but different text, When the new fact is recorded, Then the older fact is marked superseded with a pointer to the newer one, the newer fact points back at the one it superseded, and neither fact's text is silently overwritten.
6. Given a person's record holding matching facts in both active and superseded states, When a forget instruction matching them is applied, Then every matching fact is removed from the record, the returned count equals the number removed, and no matching copy remains anywhere in the record.
7. Given two people's records, When a forget instruction is applied to one person, Then the other person's facts are untouched.

**Definition of Success:** The crew stores no fact about a person without provenance, can explain any stored fact's source and supersession chain on demand, supersedes contradicted facts instead of overwriting them, and provably removes every matched copy when the owner says forget — all pinned by the tests named above, over a fake in-memory store.

## Tracking

- GitHub: `stories/US-FW-118-relationship-memory-provenance.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
