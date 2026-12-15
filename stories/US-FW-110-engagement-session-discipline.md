# US-FW-110 — Social engagement sessions run with study-first discipline, caps, and safety stops

**Story:** As a Spokbot owner whose accounts engage on social platforms, I want each engagement session planned study-first under per-action caps and pacing, stopped immediately on any platform safety signal, and counted only from read-back-verified actions, so that my accounts grow without ever trading safety for volume.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-190-engagement-session.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-110.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-110.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/engagement-session.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/engagementSession.js`
lands. The contract the tests pin:

- `planSessionActions({ caps, done, candidates })` returns
  the actions to take this session. `caps` maps an action
  type (like, follow, reply) to its session limit, plus a
  `minGapSeconds` pacing entry that is configuration, not
  an action type. `done` maps an action type to how many
  have already been taken this session. The plan never
  exceeds the remaining count (cap minus done) for any
  action type; when a cap is already hit, that type
  appears zero times. Each planned action is its candidate
  plus an `offsetSeconds` at-or-after offset: the first
  action sits at 0 and every later action is at least
  `minGapSeconds` after the previous one.
- `evaluateSessionEvent(event)` returns `'stop'` for a
  platform warning, a lock notice, a rate-limit message,
  a CAPTCHA, or a verification demand, and `'continue'`
  otherwise. An event is a string or an object carrying
  `type`, `text`, or `message` fields. A stop ends the
  session immediately and is the one always-report case:
  it is surfaced to the owner even when nothing else in
  the session is.
- `countVerifiedActions(actions)` returns
  `{ count, unverified }`: `count` is only the actions
  whose read-back verification succeeded
  (`verified: true`); an action posted but not verified
  on its thread is recorded in `unverified` and is never
  counted.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation runs social
engagement by hand-held discipline: it studies an account
before acting, works under per-action caps, paces actions
apart, stops the moment a platform warns, locks, rate
limits, CAPTCHAs, or demands verification, and counts
only actions it read back and verified on their threads.
Spokbot has no equivalent guardrail module: nothing in
this tree plans a capped, paced session, classifies a
platform safety signal as a hard stop, or separates
verified actions from merely posted ones. This story is
only that discipline layer as pure functions; driving a
live platform session follows in the same fix loop.

**Acceptance criteria:**

1. Given caps and done counts where some actions remain, When a session is planned from a candidate list, Then the plan contains no more of any action type than its cap minus its done count.
2. Given a cap that is already hit by the done count, When a session is planned, Then that action type appears zero times in the plan.
3. Given a configured minimum gap, When a session is planned, Then the first action's offset is 0 and every later action's offset is at least the minimum gap after the previous action's offset.
4. Given a platform warning, a lock notice, a rate-limit message, a CAPTCHA, or a verification demand, When the session event is evaluated, Then the result is `stop`.
5. Given an ordinary session event that is none of those safety signals, When the session event is evaluated, Then the result is `continue`.
6. Given a mix of actions where only some carry a successful read-back verification, When the actions are counted, Then only the verified ones are counted and the rest are recorded as unverified.

**Definition of Success:** A session planner exists that a live engagement run can call to get a capped, paced action list that can never overshoot a per-type limit, a single classifier decides stop-versus-continue for every platform safety signal, and the session's reported count is exactly its read-back-verified actions — unverified posts are visible as unverified and never inflate the count.

## Tracking

- GitHub: `stories/US-FW-110-engagement-session-discipline.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
