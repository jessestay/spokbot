# US-FW-112 — Growth experiment lifecycle: test cells with pass and kill bars and grade dates

**Story:** As a Spokbot owner running growth experiments, I want every new idea registered as a test cell carrying a hypothesis, a sample definition, a pass bar, a kill bar, and a grade date, and graded against those bars on that date, so that growth decisions follow proof instead of opinion and no experiment drifts ungraded.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-192-experiment-lifecycle.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-112.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-112.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/experiment-lifecycle.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/experimentRegister.js`
lands. The contract the tests pin:

- `createTestCell(spec)` returns `{ valid: false, missing }`
  naming every missing element for an incomplete spec,
  and `{ valid: true, cell }` for a complete one. A cell
  is valid only when the spec carries a `hypothesis`, a
  `sample` definition, a numeric `passBar`, a numeric
  `killBar`, and a `gradeDate`. The grade date must fall
  within 14 days of the spec's `createdAt` date; a later
  grade date is reported as a missing `gradeDate`. The
  returned cell carries the spec's fields plus an empty
  `history` list and `graded: false`. A new idea with no
  free test cell, pass number, kill number, or grade date
  within 14 days is not a cell.
- `gradeCell(cell, results)` takes `results` as
  `{ metric, stage }` and returns `'pass'` when the
  metric meets or beats the pass bar, `'fail'` when it
  hits or falls below the kill bar, and `'continue'`
  between the bars. Two consecutive fails at the same
  funnel stage escalate: when the metric would fail and
  the cell's `history` already shows a prior entry with
  the same `stage` and outcome `'fail'`, `gradeCell`
  returns `'escalate'` instead of `'fail'`.
- `dueForGrading(cells, today)` returns the cells whose
  grade date has arrived (grade date on or before
  `today`, both ISO dates) and that are not yet graded.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation runs growth under
an experiment discipline the owner ordered: every product
or idea is tested first to a small sample, each test
carries a pass number, a kill number, and a grade date
within 14 days, results are graded on that date, and
repeated failure at the same funnel stage escalates to a
new approach instead of more tuning of the same one.
Spokbot has no experiment register in this tree: nothing
refuses an incomplete test cell, grades a result against
pre-set bars, escalates a repeated same-stage fail, or
lists what is due for grading. This story is only that
register layer as pure functions; wiring it into the
growth workflows follows in the same fix loop.

**Acceptance criteria:**

1. Given a spec missing one or more of hypothesis, sample, pass bar, kill bar, or grade date, When a test cell is created, Then the result is `{ valid: false, missing }` naming every missing element and no cell is created.
2. Given a complete spec whose grade date is within 14 days of its creation date, When a test cell is created, Then the result is valid and the cell carries the spec's fields, an empty history, and `graded: false`.
3. Given a complete spec whose grade date is more than 14 days after its creation date, When a test cell is created, Then the result is not valid and `gradeDate` is named among the missing elements.
4. Given a cell and results whose metric meets or beats the pass bar, When the cell is graded, Then the grade is `pass`; given a metric at or below the kill bar, the grade is `fail`; given a metric between the bars, the grade is `continue`.
5. Given a cell whose history already shows a fail at the same funnel stage and new results that would fail at that stage, When the cell is graded, Then the grade is `escalate`, not a second plain `fail`.
6. Given a list of cells with grade dates before, on, and after today, some already graded, When due-for-grading is asked, Then only the ungraded cells whose grade date has arrived are returned.

**Definition of Success:** No growth idea can enter the register without a hypothesis, a sample, a pass bar, a kill bar, and a grade date within 14 days; every result grades mechanically to pass, fail, continue, or escalate against the bars set before the test ran; and the register can always answer what is due for grading today.

## Tracking

- GitHub: `stories/US-FW-112-experiment-lifecycle-register.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
