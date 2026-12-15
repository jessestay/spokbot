# US-FW-116 — Home automation runs in the home platform, verified after every change

**Story:** As a homeowner whose Spokbot crew operates my smart home, I want my routines to live in the home platform with every device change verified by read-back, so that my home automations run in exactly one place and a change is only ever reported done when the device actually did it.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-196-home-automation.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-116.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-116.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/home-automation.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/homeAutomation.js`
lands. The contract the tests pin:

- `planRoutineMigration(legacyRoutines, platformAutomations)`
  returns one plan entry per legacy routine:
  `{ routine, action, replacement }`. A platform automation
  names the legacy routine it replaces in its `replaces`
  field. A routine with a replacement is
  `{ action: 'remove_legacy', replacement: <automation name> }`
  — the legacy copy is marked for removal, never for
  parallel running; no plan entry ever carries a
  run-in-parallel action. A routine with no replacement
  yet is `{ action: 'legacy_only', replacement: null }`.
- `verifyDeviceState(expected, actual)` takes two maps of
  device name to state object and returns
  `{ results, ok }`: `results` carries one
  `{ device, match }` per device in `expected`, where
  `match` is true only when the read-back state in
  `actual` equals every expected field (a device missing
  from `actual` never matches), and `ok` is true only
  when every device matches. A change counts only when
  the device's read-back state matches what was asked for.
- `checkProtectedConfigs(before, after, protectedNames)`
  takes two maps of configuration name to content and
  returns the names, in `protectedNames` order, of any
  protected configuration whose content differs between
  `before` and `after` (changed or missing counts as
  changed). A change run that alters a protected
  configuration is reported as failed even if its own
  target change worked — callers treat a non-empty return
  as failure of the whole run.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation runs the owner's
smart home directly — it migrates routines off legacy
automation systems into the home platform, changes device
state and then reads the state back before calling a
change done, and treats certain platform configurations
as protected, so an unrelated change that silently alters
one is a failed run, not a side effect. Spokbot can do
none of this today: there is no home-automation module in
this tree, no migration planner that guarantees a routine
never runs in two systems at once, no read-back verifier,
and no protected-configuration guard. This story is only
that operating contract, as pure functions over fake data;
wiring it to a live home platform follows separately.

**Acceptance criteria:**

1. Given a legacy routine and a platform automation whose `replaces` field names it, When a migration plan is built, Then the routine's plan entry marks the legacy copy for removal and names the replacement.
2. Given a set of legacy routines, When a migration plan is built, Then no plan entry ever marks a routine to run in parallel with its replacement, and every legacy routine appears in the plan exactly once.
3. Given a legacy routine that no platform automation replaces yet, When a migration plan is built, Then its plan entry is `legacy_only` with no replacement named.
4. Given expected device states and read-back states that match them field for field, When device state is verified, Then every device reports a match and the overall result is ok.
5. Given an expected device state and a read-back state that differs in any field, or a device missing from the read-back, When device state is verified, Then that device reports no match and the overall result is not ok.
6. Given before and after snapshots in which a protected configuration's content changed, When protected configurations are checked, Then the changed configuration's name is returned, so the run is reported failed even though its own target change worked.
7. Given before and after snapshots in which only unprotected configurations changed, When protected configurations are checked, Then no names are returned.

**Definition of Success:** The crew can plan a routine migration that never leaves a routine running in two systems, can prove a device change by read-back before reporting it done, and fails any run that touches a protected configuration — all pinned by the tests named above, with no live home platform involved yet.

## Tracking

- GitHub: `stories/US-FW-116-home-automation-operation.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
