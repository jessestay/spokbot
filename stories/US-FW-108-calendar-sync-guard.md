# US-FW-108 — Calendar management and cross-system sync with a protected-calendar guard

**Story:** As a Spokbot owner, I want my calendars managed and synced across systems with one protected calendar that sync can never write to, so that my schedule stays consistent everywhere without ever touching the calendar I marked off-limits.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-188-calendar-sync.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-108.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-108.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/calendar-sync.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/calendarSync.js`
lands. The contract the tests pin:

- `isForbiddenCalendar(calendar, forbidden)` returns true
  when the calendar's id is in the forbidden id list OR
  its name matches a forbidden name pattern — the sync
  must never write to the one calendar the owner marked
  as not-to-be-synced, whatever route reaches it.
- `planSync(events, existing, { forbidden })` returns
  `{ create, update, skip, blocked }` — an event whose
  target calendar is forbidden lands in `blocked` and
  never in `create`/`update`; an event already present
  unchanged lands in `skip`; a changed event lands in
  `update`; a new event lands in `create`.
- `classifySyncFailure(error)` returns `auth` for
  credential/OAuth errors (expired or invalid token),
  `transient` for network/5xx style failures, and
  `unknown` otherwise — an auth failure is a same-day
  surface item, not something to retry silently forever;
  the classification marks auth distinctly so the caller
  surfaces it the same day.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation reads the owner's
Google Calendar before any recommendation that involves
his time, schedules and moves events across his systems,
and treats one calendar the owner marked as
not-to-be-synced as untouchable. Spokbot has no equivalent:
nothing in this tree plans a sync, nothing guards a
protected calendar by id and by name pattern at once, and
nothing distinguishes a dead credential — which the owner
must hear about the same day — from a transient network
failure worth a quiet retry. This story is only that
planning layer: the forbidden-calendar guard, the sync
plan, and failure classification. The live calendar reads
and writes follow in the same fix loop.

**Acceptance criteria:**

1. Given a calendar whose id is in the forbidden id list, When the guard is checked, Then the calendar is forbidden.
2. Given a calendar whose name matches a forbidden name pattern, When the guard is checked, Then the calendar is forbidden even when its id is not listed; given a calendar matching neither, When the guard is checked, Then it is not forbidden.
3. Given an event whose target calendar is forbidden, When a sync is planned, Then the event lands in `blocked` and never in `create` or `update`.
4. Given an event already present unchanged in the target calendar, When a sync is planned, Then the event lands in `skip`.
5. Given an event that is present but changed, When a sync is planned, Then it lands in `update`; given a new event, When a sync is planned, Then it lands in `create`.
6. Given a credential or OAuth failure such as an expired or invalid token, When the failure is classified, Then it is classified as `auth`, distinct from other failures, so it is surfaced the same day instead of retried silently forever.
7. Given a network or 5xx style failure, When the failure is classified, Then it is `transient`; given any other failure, When it is classified, Then it is `unknown`.

**Definition of Success:** A sync plan can be produced for any set of events in which the protected calendar provably receives no creates or updates — every event aimed at it is blocked by id or by name — unchanged events are skipped, changed and new events are planned, and a credential failure is classified as `auth` so it reaches the owner the same day rather than looping in silent retries.

## Tracking

- GitHub: `stories/US-FW-108-calendar-sync-guard.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
