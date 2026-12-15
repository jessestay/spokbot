# US-FW-111 — Scheduled dispatch evidence: a scheduled post that did not fire is detected, never silently lost

**Story:** As a Spokbot owner whose posts go out on a schedule, I want every scheduled reservation checked against published-post evidence, so that a post that never fired is surfaced as a defect the same day instead of being silently lost.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-191-dispatch-evidence.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-111.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-111.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/dispatch-evidence.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/dispatchEvidence.js`
lands. The contract the tests pin:

- `checkDispatches(reservations, evidence)` returns one
  result per reservation, each result carrying
  `{ reservationId, channel, status }`. A reservation is
  `{ id, channel, postRef, scheduledFor, status }`, where
  `postRef` is the reservation's own post identity and
  `scheduledFor` is its ISO time. Evidence is a list of
  published posts `{ channel, postRef, publishedAt }`.
  The status is `'fired'` when a matching published post
  exists in evidence, `'cancelled'` when the reservation
  itself was cancelled, `'pending'` when its time has
  not yet come, and `'empty'` when its time has passed
  and no matching post exists. Matching is by the
  reservation's own post and channel identity
  (`postRef` and `channel` together), never by
  approximate time alone: a different post published at
  the same time on the same channel does not make a
  reservation fired.
- `summarizeDispatchCheck(results)` returns
  `{ fired, empty, pending, cancelled, alarm }` counting
  the results by status, where `alarm` is true exactly
  when `empty > 0`. An empty reservation is a defect to
  surface the same day, and the affected channels are
  named in the results the summary counts.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation treats a scheduled
post as a promise that must be verified: scheduled items
are checked against what actually published, and a slot
that produced nothing is a defect to raise the same day,
not a gap nobody notices. Spokbot schedules work but has
no evidence check in this tree: nothing reconciles a
reservation against published posts, and nothing alarms
when a reservation's time passes with nothing to show
for it. This story is only that reconciliation layer as
pure functions; wiring it into the live schedulers
follows in the same fix loop.

**Acceptance criteria:**

1. Given a reservation whose own post identity and channel appear in the published evidence, When dispatches are checked, Then that reservation's status is `fired`.
2. Given a reservation that was itself cancelled, When dispatches are checked, Then its status is `cancelled`, whether or not its time has passed.
3. Given a reservation whose scheduled time has not yet come, When dispatches are checked, Then its status is `pending`.
4. Given a reservation whose scheduled time has passed and no matching post exists in evidence, When dispatches are checked, Then its status is `empty`.
5. Given evidence holding a different post published at the same time on the same channel, When dispatches are checked, Then the reservation is not `fired` — matching is by post and channel identity, never by approximate time alone.
6. Given check results that include at least one empty reservation, When the check is summarized, Then the summary counts each status and `alarm` is true; given no empty reservations, `alarm` is false.

**Definition of Success:** Every scheduled reservation reconciles to exactly one evidence-based status, a reservation whose time passed with no matching published post reads `empty` and raises the summary alarm the same day with its channel named in the results, and no scheduled post can vanish silently again.

## Tracking

- GitHub: `stories/US-FW-111-dispatch-evidence-check.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
