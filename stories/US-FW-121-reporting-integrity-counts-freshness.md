# US-FW-121 — Reporting integrity: counts with composition, claims labeled

**Story:** As the owner reading the Spokbot crew's reports, I want every count to carry its composition and every load-bearing claim to carry a verified or unverified label earned in the current run, so that I never act on a bare total or on a claim nobody actually checked this time.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-201-reporting-integrity.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-121.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-121.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/reporting-integrity.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/reportingIntegrity.js`
lands. The contract the tests pin:

- `countWithComposition(rows, isTestRow)` returns
  `{ counted, excluded, total }` — always an object,
  never a bare number. `total` is the number of rows
  that existed, `excluded` is how many `isTestRow`
  flagged as test or internal rows, and `counted` is
  `total - excluded`. A reported count always carries
  its composition: how many rows existed, how many were
  excluded as test/internal rows, and how many were
  counted.
- `verifyClaims(claims, liveSources)` takes claims of
  the shape `{ text, sourceId, sourceKind }` and the
  list of source ids actually read in this run, and
  returns one `{ text, sourceId, sourceKind, status }`
  per claim. Each claim names the live source that
  outranks every record; a claim is `'verified'` only
  when its `sourceKind` is `'live'` AND its `sourceId`
  was actually read in this run (the source read is an
  input, not an assumption). Otherwise the claim is
  labeled `'unverified'` in the output — a report may
  carry an unverified claim only with the label attached.
- `buildReport({ counts, claims })` returns
  `{ counts, claims }`: a report whose every count
  carries its composition object and whose every
  load-bearing claim carries its verified/unverified
  label. A claim sourced from a previous report or a run
  record is `'unverified'` by construction: even if a
  claim arrives at `buildReport` labeled `'verified'`
  with `sourceKind` `'prior_report'` or `'run_record'`,
  the built report labels it `'unverified'`.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation reports under two
standing rules the owner set after being burned by their
absence: counts are stated with their composition (a real
subscriber count and a raw database count for the same
list once differed by orders of magnitude, and reconciling
them silently would have hidden test and internal rows),
and a claim counts as verified only when it was checked
against the live source in that run — anything carried
over from an earlier report or a run record is labeled
unverified, never silently upgraded. Spokbot has no such
guard in this tree: nothing stops a crew report from
carrying a bare total or a stale claim dressed as a fresh
check. This story is only that reporting contract, as
pure functions over fake rows and claims; wiring it into
the crew's digests and packages follows separately.

**Acceptance criteria:**

1. Given a set of rows, some of them test or internal rows, When the rows are counted, Then the result is an object carrying the counted rows, the excluded rows, and the total rows that existed — never a bare number.
2. Given a set of rows with no test or internal rows, When the rows are counted, Then the excluded count is zero and the counted count equals the total.
3. Given a claim whose named live source was actually read in this run, When claims are verified, Then the claim is labeled `verified`.
4. Given a claim whose named live source was not read in this run, When claims are verified, Then the claim is labeled `unverified` — the label travels with the claim in the output.
5. Given counts and claims, When a report is built, Then the report's counts carry their full composition and every claim carries its verified or unverified label.
6. Given a claim sourced from a previous report that arrives labeled verified, When a report is built, Then the built report labels that claim `unverified` — a prior report is never a live source.

**Definition of Success:** No crew report can carry a bare total — every count shows how many rows existed, how many were excluded as test or internal, and how many were counted — and no claim reads as checked unless its live source was read in that run, with prior-report claims labeled unverified by construction. All pinned by the tests named above, over fake rows and claims.

## Tracking

- GitHub: `stories/US-FW-121-reporting-integrity-counts-freshness.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
