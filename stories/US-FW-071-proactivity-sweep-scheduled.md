# US-FW-071 — The proactivity sweep is scheduled work, not a library

**Story:** As a Spokbot user, I want the crew's daily proactivity sweep to be declared in the engine schedule manifest and installed by the deployment, so that Bots offer work, flag problems, and follow up unprompted instead of only ever waiting to be tasked.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-151-proactivity-sweep-scheduled.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-071.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-071.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/proactivity-schedule.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/proactivitySchedule.js`
lands. The contract the tests pin:

- `SWEEP_SCHEDULE_ID` is the stable manifest id of the
  sweep entry (`proactivity-sweep`).
- `buildSweepScheduleEntry()` returns the manifest entry:
  the sweep id, a daily cadence, and a command that runs
  `engine/proactivitySweep.js` — the existing mechanism,
  scheduled, not a new mechanism.
- `findScheduleGaps(manifest)` returns an empty list when
  the manifest declares a correct sweep entry, and names
  the gap when the entry is missing or its command does
  not run the sweep script — a missing schedule is a
  defect that can be detected, not a silent absence.
- `isSweepDue(state, day)` decides due-ness per Denver
  day from the sweep's own recorded state: never run is
  due, already run today is not due, last run on an
  earlier day is due again.
- `buildTimerSpec(entry)` returns the deployment timer
  spec for the entry (unit name, daily calendar trigger,
  the entry's command) so an installer can create the
  timer from the same manifest entry — one source of
  truth for what runs and when.

**Background:** Persona campaign rows #25 (proactive
initiative) and #2 (primary Bot coordination + proactive
check-in), both scored
WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-12-01. The
mechanism is real and tested: `engine/proactivitySweep.js`
posts one daily sweep directive per agent through the
normal directive path (each agent must file a real
"[Opportunity]" Vikunja ticket or reply with the searches
it ran), and its suites pass in the staging soak tree.
But in the staging deployment it never fires:
proactivitySweep appears in no schedule (not in
`engine/schedules.json`, no cron entry, no systemd
timer), no `proactivity-sweeps.json` state file exists
anywhere in the tree, and the staging poller log contains
zero "PROACTIVITY SWEEP" directives. The capability is a
library, not a behavior. This story is only the schedule
contract layer: the manifest entry, a detectable gap
check, the due-ness decision, and the timer spec an
installer consumes. Installing the timer in the staging
deployment and proving a sweep directive lands and is
worked follow in the same fix loop. The hourly standup
entry already exists in the manifest and is out of scope.

**Acceptance criteria:**

1. Given the schedule contract, When the sweep schedule entry is built, Then it carries the stable sweep schedule id and a daily cadence.
2. Given the schedule contract, When the sweep schedule entry is built, Then its command runs `engine/proactivitySweep.js` through the normal engine path.
3. Given a schedule manifest that declares a correct sweep entry, When schedule gaps are checked, Then no gap is reported for the sweep.
4. Given a schedule manifest with no sweep entry, When schedule gaps are checked, Then the missing sweep entry is named as a gap.
5. Given a schedule manifest whose sweep entry's command does not run the sweep script, When schedule gaps are checked, Then that misconfiguration is named as a gap.
6. Given sweep state showing the sweep has never run, When due-ness is decided for a day, Then the sweep is due.
7. Given sweep state showing the sweep already ran on that same Denver day, When due-ness is decided, Then the sweep is not due again that day.
8. Given sweep state showing the last run on an earlier Denver day, When due-ness is decided for today, Then the sweep is due.
9. Given the sweep schedule entry, When a deployment timer spec is built, Then it names a timer unit, a daily calendar trigger, and the entry's own command.

## Tracking

- GitHub: `stories/US-FW-071-proactivity-sweep-scheduled.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
