# US-FW-120 — The prediction register: dated, falsifiable, graded on time

**Story:** As the owner making decisions on the Spokbot crew's forecasts and test plans, I want every prediction registered with a pass bar and a grade date and graded when that date arrives, so that no prediction quietly expires unjudged and the crew's track record is a fact instead of a memory.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-200-prediction-register.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-120.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-120.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/prediction-register.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/predictionRegister.js`
lands. The contract the tests pin:

- A register is a plain array of prediction records;
  callers start from `[]` and add records returned by
  `registerPrediction`. All dates are ISO date strings
  (`YYYY-MM-DD`), compared as dates.
- `registerPrediction({ claim, passBar, gradeDate, owner })`
  validates one prediction and returns
  `{ ok: true, prediction }`, where the prediction
  carries a module-assigned `id`, the `claim`, `passBar`,
  `gradeDate`, and `owner` verbatim, plus
  `verdict: null` and `outcome: null`. A prediction with
  no grade date or no pass bar is rejected with
  `{ ok: false, missing: [...] }` naming each missing
  field (`'gradeDate'`, `'passBar'`) — an undated or
  unfalsifiable prediction is not a prediction.
- `duePredictions(register, today)` returns the
  predictions whose grade date has arrived (grade date
  on or before `today`) and that carry no verdict yet.
- `gradePrediction(register, id, { verdict, outcome })`
  records the verdict — `'pass'` or `'fail'`, judged
  against the entry's own pass bar — WITH the outcome
  that decided it, returning `{ ok: true, prediction }`.
  Grading an already-graded prediction is refused with
  `{ ok: false, reason: 'already_graded' }` and the
  original verdict stands; an unknown id returns
  `{ ok: false, reason: 'not_found' }`.
- `overdueUngraded(register, today)` returns predictions
  strictly past their grade date (grade date before
  `today`) with no verdict — the register's watcher
  exists to name these, so a prediction can never
  quietly expire.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation runs its growth
and product decisions as dated, falsifiable tests: every
test cell is registered up front with a sample, a pass
number, a kill number, and a grade date, and verdicts are
rendered on those dates against those bars — a discipline
that exists because ungraded predictions drift into
whichever story the outcome makes comfortable. Spokbot
has no equivalent in this tree: no register, no rejection
of undated or bar-less predictions, no due or overdue
queries a watcher could run. This story is only that
register contract, as pure functions over a fake
register; wiring a watcher schedule to it follows
separately.

**Acceptance criteria:**

1. Given a prediction with a claim, a pass bar, a grade date, and an owner, When it is registered, Then the returned prediction carries all four fields with no verdict yet.
2. Given a prediction with no grade date, no pass bar, or neither, When registration is attempted, Then it is rejected and the rejection names each missing field.
3. Given a register holding predictions with grade dates before, on, and after today, none of them graded, When due predictions are asked for, Then exactly those whose grade date has arrived are returned.
4. Given a register holding a graded prediction whose grade date has arrived, When due predictions are asked for, Then the graded prediction is not returned.
5. Given an ungraded prediction, When it is graded with a verdict and the outcome that decided it, Then the prediction records both the verdict and the outcome.
6. Given an already-graded prediction, When grading is attempted again, Then it is refused and the original verdict and outcome stand.
7. Given a register holding a prediction past its grade date with no verdict, When overdue ungraded predictions are asked for, Then that prediction is named; a prediction due today but not yet past its date is not named overdue.

**Definition of Success:** Every prediction in the register is dated and falsifiable by construction, due predictions surface on their grade dates, verdicts are recorded once with the deciding outcome, and a watcher can always name the predictions that are overdue and ungraded — so no prediction quietly expires. All pinned by the tests named above, over a fake register.

## Tracking

- GitHub: `stories/US-FW-120-prediction-register-grading.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
