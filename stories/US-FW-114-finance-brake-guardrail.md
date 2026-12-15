# US-FW-114 — The finance brake: a mechanical high-water-mark guardrail

**Story:** As a Spokbot owner with money at risk in a position, I want a mechanical brake that fires at 85 percent of the account's high-water mark, refuses to act on numbers that do not reconcile, and produces an ordered de-risk plan as data, so that a drawdown triggers a pre-decided protective plan instead of an improvised decision under pressure.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-194-finance-brake.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-114.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-114.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/finance-brake.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/financeBrake.js`
lands. The contract the tests pin:

- `computeTrigger(highWaterMark)` returns the trigger
  at 85% of the high-water mark, rounded to cents.
- `evaluateBrake({ total, highWaterMark, components })`
  returns `{ fired, trigger, distance, dataFailure }`.
  `components` is the list of amounts that must sum to
  `total`. `fired` is true when the reconciled total is
  at or below the trigger; `distance` is the total minus
  the trigger, rounded to cents. When the components do
  not reconcile with the total, `dataFailure` is true
  and `fired` is false — a brake never trades on numbers
  that do not add up.
- `planDerisk(state)` returns the ordered de-risk plan
  as data only — a JSON-serializable list of step
  objects, never an executed trade. The order is: cancel
  every resting order on the position's contract first,
  then close the position, then verify zero open orders
  remain, then record the event, then a final verify
  step, so every plan ends with a verify step. The plan
  names the survivor-order rule on its verify steps:
  after any close, no resting order may survive on a
  closed contract. The module plans; it never executes
  trades.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation guards the owner's
positions with a pre-decided mechanical rule: a trigger
set at a fixed fraction of the high-water mark, checked
against numbers that must reconcile before they are
trusted, and a de-risk sequence decided in advance —
resting orders cancelled before the close, zero open
orders verified after it, the event recorded — so a bad
day executes a plan instead of provoking an improvised
one. Spokbot has no such guardrail in this tree: nothing
computes the trigger, refuses unreconciled totals, or
emits the ordered plan. This story is only that guardrail
layer as pure functions; any live evaluation wiring
follows in the same fix loop, and execution stays outside
this module by design.

**Acceptance criteria:**

1. Given a high-water mark, When the trigger is computed, Then it is 85 percent of the high-water mark, rounded to cents.
2. Given a reconciled total at or below the trigger, When the brake is evaluated, Then `fired` is true, `dataFailure` is false, and `distance` is the total minus the trigger.
3. Given a reconciled total above the trigger, When the brake is evaluated, Then `fired` is false and `dataFailure` is false.
4. Given components that do not sum to the stated total, When the brake is evaluated, Then `dataFailure` is true and `fired` is false, even if the stated total sits at or below the trigger.
5. Given a position state, When a de-risk plan is produced, Then it is data only, ordered cancel resting orders, close the position, verify zero open orders, record the event, and a final verify step, and it names the survivor-order rule that no resting order may survive on a closed contract.

**Definition of Success:** The brake's trigger is a pure function of the high-water mark that anyone can recompute, an evaluation on unreconciled numbers reports a data failure and never fires, and when the brake does fire the output is a complete, ordered, survivor-order-safe de-risk plan as data — decided before it is needed, and executed by nothing in this module.

## Tracking

- GitHub: `stories/US-FW-114-finance-brake-guardrail.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
