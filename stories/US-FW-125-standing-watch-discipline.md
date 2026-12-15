# US-FW-125 — Standing watches: check on schedule, speak only on a trigger

**Story:** As a Spokbot owner, I want standing watches that check on schedule and speak only when a trigger condition is actually met in a live check, so that routine checks stay silent, trigger reports carry fresh evidence, and no watch ever spends my money on its own.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-205-standing-watch.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-125.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-125.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/standing-watch.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/standingWatch.js`
lands. The contract the tests pin:

- `evaluateWatch({ observations, trigger, runStartedAt })`
  applies `trigger` (a predicate over one observation) to
  the observations read at the source in this run and
  returns `{ state: 'triggered', action: 'report_trigger',
  evidence }` only when the trigger condition is met,
  where `evidence` is the observation that met it. A
  routine check that finds nothing returns
  `{ state: 'silent' }` — a check that finds nothing is
  not a report.
- Freshness: an observation whose `observedAt` is older
  than the run's `runStartedAt` cannot trigger. Prices and
  availability in a trigger report come from the live check
  in the same run, never from a previous run's observation.
- Read-only ceiling: a watch NEVER returns a purchase or
  booking action. The strongest action any watch result
  carries is `'report_trigger'`, for the owner to decide
  on; no state of `evaluateWatch` carries a `buy`, `book`,
  `order`, or `purchase` action.
- `assertWatchReadOnly(plan)` is the guard for watch
  plans: it returns `true` for a read-only plan and
  `false` for any plan carrying a purchase or booking
  action, whether the plan names its actions as a single
  `action` string or an `actions` list.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation runs standing watches for the owner —
price and availability watches, account and payment
watches, restock watches — on a schedule, staying silent
while nothing has changed and surfacing a report only
when a watched condition actually trips, always with
evidence from a fresh live check and never buying or
booking anything itself. Spokbot has no watch discipline
today: nothing in this tree defines when a scheduled check
may speak, requires trigger evidence to come from the
current run, or fences a watch off from purchase actions.
This story is only that discipline layer: trigger
evaluation, freshness, and the read-only guard. The
schedulers and the live checkers behind the watches follow
in the same fix loop.

**Acceptance criteria:**

1. Given observations from this run in which the trigger condition is met, When the watch is evaluated, Then it returns a triggered state with the meeting observation as evidence and the action `report_trigger`.
2. Given observations from this run in which the trigger condition is not met, When the watch is evaluated, Then it returns a silent state and no report.
3. Given no observations at all, When the watch is evaluated, Then it returns a silent state.
4. Given an observation that meets the trigger condition but was observed before this run started, When the watch is evaluated, Then it stays silent — a previous run's observation cannot trigger.
5. Given a triggered watch result, When its action is inspected, Then the action is `report_trigger` and never a purchase or booking action in any state.
6. Given a watch plan whose actions are all read-only, When the read-only guard checks it, Then the guard returns true.
7. Given a watch plan carrying a purchase or booking action, whether as a single action or in an actions list, When the read-only guard checks it, Then the guard returns false.

**Definition of Success:** Every Spokbot standing watch is silent on a routine check, speaks only when its trigger is met by an observation from the current run, carries that fresh observation as its evidence, and can never return or plan a purchase or booking — the strongest thing a watch does is report a trigger for the owner to decide on.

## Tracking

- GitHub: `stories/US-FW-125-standing-watch-discipline.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
