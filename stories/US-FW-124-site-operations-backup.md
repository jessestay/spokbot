# US-FW-124 — Site operations: daily traverse, health, and a backup that has been restore-tested

**Story:** As a Spokbot owner, I want my site traversed daily with every gap named and its backups judged on freshness and a successful restore test, so that a down site is treated as the highest-priority incident and a backup that has never been restored is never mistaken for a safety net.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-204-site-operations.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-124.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-124.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/site-operations.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/siteOperations.js`
lands. The contract the tests pin:

- `evaluateTraverse(pages)` takes per-page check results
  shaped `{ page, loaded, expectedMarkers, foundMarkers }`
  and returns `{ healthy, gaps }`. A page counts toward
  health only when it actually loaded AND every expected
  content marker was found. Every other page produces a
  named gap `{ page, missing }`, where `missing` lists
  `'load'` when the page did not load and each expected
  marker that was not found. Gaps are named one by one,
  never averaged away: `healthy` is true only when there
  are no gaps at all.
- `planBackup({ backups, now, keepCount, restoreTestedAt })`
  takes backups shaped `{ id, createdAt }` and returns
  `{ ok, problems, outsideRetention }`. `problems`
  includes `'stale'` when the newest backup is older than
  a day (or there are no backups at all),
  `'never_restore_tested'` when `restoreTestedAt` is null
  (no restore test has ever succeeded — a backup that has
  never been restore-tested is not yet a backup), and
  `'over_retention'` when more backups exist than
  `keepCount`; in that case `outsideRetention` names the
  ids of the oldest backups outside the keep window, as
  data for a later prune step — this function never
  deletes anything. `ok` is true only when `problems` is
  empty.
- `classifySiteIncident({ reachable, httpStatus, degradedPages })`
  returns `'code_red'` when the site is unreachable or
  answers with a server error (status 500 or above) — the
  owner's site being down is the highest priority class
  and outranks all other work; `'gap'` when the site
  answers but a page is degraded (a non-OK status below
  500, or `degradedPages` above zero); and `'ok'` when the
  site is reachable, answers 200, and no page is degraded.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation watches the owner's public site:
traversing its pages, treating any outage as a code-red
all-hands incident, and keeping backups whose value is
only real once a restore has been proven. Spokbot has no
site-operations layer today: nothing in this tree
traverses a site and names its gaps page by page, nothing
judges a backup set on freshness, retention, and restore
testing, and nothing classifies a site outage as the
top-priority incident class. This story is only that
evaluation layer — traverse verdicts, backup judgement,
and incident classification, all over supplied check
results. Performing the live traverse, taking the backups,
and running the restore tests follow in the same fix
loop.

**Acceptance criteria:**

1. Given per-page results where every page loaded with all of its expected content markers found, When the traverse is evaluated, Then the site is healthy and there are no gaps.
2. Given a page that loaded but is missing an expected content marker, When the traverse is evaluated, Then the site is not healthy and the gap names that page and the missing marker.
3. Given a page that did not load at all, When the traverse is evaluated, Then the site is not healthy and the gap names that page and its load failure, alongside any healthy pages — the gap is named, never averaged away.
4. Given a backup set whose newest backup is less than a day old, within the keep count, with a successful restore test on record, When the backup plan is judged, Then it is ok with no problems.
5. Given a backup set whose newest backup is older than a day, When the backup plan is judged, Then it is not ok and the problems include `stale`.
6. Given a backup set with no successful restore test ever recorded, When the backup plan is judged, Then it is not ok and the problems include `never_restore_tested`.
7. Given more backups than the keep count, When the backup plan is judged, Then the problems include `over_retention` and the backups outside the keep window are named by id as data for a later prune step — nothing is deleted.
8. Given no backups at all, When the backup plan is judged, Then it is not ok and the problems include `stale`.
9. Given the owner's site is unreachable, When the incident is classified, Then it is `code_red`, the highest priority class.
10. Given the owner's site answers with a server error status, When the incident is classified, Then it is `code_red`.
11. Given the owner's site answers but a single page is degraded, When the incident is classified, Then it is `gap`, not `code_red` and not `ok`.
12. Given the owner's site is reachable, answers 200, and no page is degraded, When the incident is classified, Then it is `ok`.

**Definition of Success:** Spokbot's daily site traverse reports healthy only for pages that actually loaded with their expected content, names every gap individually, judges backups stale after a day and worthless until a restore test has succeeded, names over-retention backups for a later prune without deleting anything, and classifies a down owner site as `code_red` above all other work.

## Tracking

- GitHub: `stories/US-FW-124-site-operations-backup.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
