# US-FW-113 — The job-application engine's queue discipline

**Story:** As a Spokbot owner whose engine applies to jobs on my behalf, I want the daily queue sweep to record only verified submissions in an append-only ledger, surface any question only I can answer instead of inventing one, and account for the day with its full composition, so that I can trust the application counts and no application silently stalls or double-submits.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-193-job-application-queue.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-113.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-113.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/job-application-queue.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/jobApplicationQueue.js`
lands. This story extends the registry's existing
job-submission and append-only-ledger stories, which
cover submitting and recording; this story covers the
daily sweep around them. The contract the tests pin:

- `recordSubmission(ledger, entry)` appends a verified
  submission to the ledger (an array) and returns
  `{ added: true }`. An entry whose confirmation identity
  (`confirmationId`) already exists in the ledger is
  rejected as a duplicate — it returns
  `{ added: false, reason: 'duplicate' }` and the ledger
  is unchanged, byte-identical in content. The module is
  append-only: it exposes no update or remove function,
  and no function in it ever edits or removes an entry.
- `surfaceBlockedQuestion(application)` returns
  `{ blocked: true, question }` carrying the exact
  question text for an application stopped on a question
  only the owner can answer, and `{ blocked: false }`
  for one that is not stopped. The function never
  invents an answer: no result it returns carries an
  answer to a blocked question.
- `dailyAccounting({ submitted, target, queued, blocked })`
  returns the day's counts with composition:
  `{ submitted, target, queued, blocked, blockedQuestions }`
  where `submitted` is the count of verified submissions
  given, `queued` is the count still queued, `blocked`
  is the count blocked, and `blockedQuestions` carries
  each blocked item's `{ id, question }` — how many are
  blocked and on what.
- `nextQueueBatch(queue, n)` returns the next `n`
  workable items in queue order, skipping blocked ones;
  blocked items stay in the queue and in the accounting
  — a blocked item is never silently dropped from the
  queue's counts.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation runs a daily
job-application effort by hand-held discipline: only
verified submissions are counted, each is recorded once
in an append-only ledger, an application stopped on a
question only the owner can answer is surfaced to the
owner verbatim rather than answered by invention, and
the day's report states its composition — verified
submissions against the target, how many remain queued,
and how many are blocked and on what. Spokbot's existing
registry stories cover submitting an application and
keeping the ledger; the daily sweep discipline around
them — duplicate rejection, blocked-question surfacing,
composition accounting, and batch selection that never
drops a blocked item — does not exist in this tree. This
story is only that sweep layer as pure functions; wiring
it into the live application engine follows in the same
fix loop.

**Acceptance criteria:**

1. Given a ledger and a verified submission entry with a new confirmation identity, When the submission is recorded, Then it is appended to the ledger and the result reports it added.
2. Given a ledger already holding an entry with the same confirmation identity, When the same submission is recorded again, Then it is rejected as a duplicate and the ledger's content is byte-identical to before the attempt.
3. Given the queue module, When its surface is inspected, Then it exposes no update or remove function — the ledger is append-only.
4. Given an application stopped on a question only the owner can answer, When the blocked question is surfaced, Then the result is blocked and carries the exact question text, and no answer to that question appears anywhere in the result.
5. Given a day's verified submissions, target, queue, and blocked list, When the daily accounting is produced, Then it returns the verified submission count, the target, the queued count, the blocked count, and each blocked item's question.
6. Given a queue mixing workable and blocked items, When the next batch of a given size is taken, Then it contains that many workable items in queue order, skipping blocked ones, and the blocked items remain in the queue.

**Definition of Success:** The daily sweep records each verified submission exactly once in an append-only ledger a duplicate can never corrupt, every owner-only question reaches the owner verbatim with no invented answer anywhere in the system, and the day's accounting always shows its composition — submitted against target, still queued, and blocked with the questions named — while batch selection works around blocked items without ever dropping them from the counts.

## Tracking

- GitHub: `stories/US-FW-113-job-application-queue-discipline.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
