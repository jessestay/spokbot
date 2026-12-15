# US-FW-127 — Expert-network and survey applications: apply the same day, answer only from the record

**Story:** As a Spokbot owner, I want every expert-network and survey invitation applied to the same day it surfaces, with screener answers drawn only from my record, so that no paid opportunity lapses unapplied and no answer is ever guessed in my name.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-207-expert-applications.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-127.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-127.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/expert-applications.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/expertApplications.js`
lands. The contract the tests pin:

- `planApplication(invite, today)` takes an invite shaped
  `{ id, surfacedOn, appliedOn }` (dates as `YYYY-MM-DD`
  strings) and the current date. A fresh invite that
  surfaced today and is not yet applied returns
  `{ action: 'apply', due: 'same_day' }`. An invite that
  surfaced before today and is still unapplied returns
  `{ action: 'escalate', reason: 'missed_same_day' }` — an
  invite is never left unapplied past its arrival day
  without a named reason. An invite already applied
  returns `{ action: 'none', reason: 'already_applied' }`.
- `answerScreener(questions, record)` takes questions
  shaped `{ text, field }` and the owner's record (a map
  from field name to the truthful value). It answers ONLY
  the questions the record can truthfully answer (the
  field is present in the record with a non-empty value),
  returning `{ answers, stopped: null }` when every
  question is answerable, where each answer carries the
  question's field and the record's value. When a question
  cannot be answered truthfully from the record, it
  returns `{ answers: <the answers so far>, stopped:
  <the exact question text> }` — the application stops
  there and the question is surfaced verbatim. There is
  no code path that guesses an answer.
- `consentDecision(invite)` reads the invite's
  `consentKind`: `'platform_terms'` (a standard platform
  consent the owner has pre-authorized) returns `'click'`
  — the consent is clicked on his behalf. Anything else,
  including `'substance_restriction'` (a consent that
  changes the substance, for example barring assistance in
  the work itself) and any unrecognized kind, returns
  `'surface'` — it is surfaced to the owner, and the work
  such a consent governs stays the owner's personally.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation applies to every expert-network
survey and consultation invitation that reaches the owner
the same day it surfaces, answers screeners truthfully
from his record, stops and surfaces verbatim any question
his record cannot truthfully answer, and clicks the
platform consents he has pre-authorized while surfacing
anything beyond platform terms. Spokbot has none of this
today: nothing in this tree plans a same-day application,
escalates a missed one, constrains screener answers to
the record, or distinguishes a platform consent from a
substance restriction. This story is only that
planning-and-answering layer. Driving a portal submission
in the browser follows in the same fix loop.

**Acceptance criteria:**

1. Given an invitation that surfaced today and has not been applied to, When the application is planned, Then the plan is to apply with the due marker `same_day`.
2. Given an invitation that surfaced before today and is still unapplied, When the application is planned, Then the plan escalates with the reason `missed_same_day`.
3. Given an invitation that has already been applied to, When the application is planned, Then the plan is no action with the reason `already_applied`.
4. Given screener questions whose fields are all present in the owner's record, When the screener is answered, Then every question is answered from the record and nothing is stopped.
5. Given a screener question whose field the owner's record cannot truthfully answer, When the screener is answered, Then the answers so far are returned, the application stops at that question, and the stopped value is the exact question text — no answer is guessed.
6. Given a screener whose first question is unanswerable from the record, When the screener is answered, Then no answers are returned and the application stops at that first question.
7. Given an invitation carrying a standard platform consent, When the consent decision is made, Then the decision is `click` on the owner's pre-authorization.
8. Given an invitation carrying a consent that restricts the substance of the work, When the consent decision is made, Then the decision is `surface` — the work it governs stays the owner's personally.
9. Given an invitation carrying an unrecognized consent kind, When the consent decision is made, Then the decision is `surface` — unknown consents are never clicked by default.

**Definition of Success:** Every expert-network invitation Spokbot sees gets a same-day application plan or a named escalation, screener answers come only from the owner's record with any unanswerable question stopping the application and surfacing verbatim, and only pre-authorized platform consents are clicked — substance restrictions and unknown consents are always surfaced.

## Tracking

- GitHub: `stories/US-FW-127-expert-network-applications.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
