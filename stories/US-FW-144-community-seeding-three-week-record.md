# US-FW-144 — Community seeding runs for three logged weeks before launch (SP-G2)

**Story:** As a Spokbot launch operator, I want three weeks of value-first contributions in the seeded communities logged with dates and links before launch, so that Spokbot arrives in those rooms as a known contributor instead of a stranger with a launch post.

**Difficulty:** 5 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the seeded communities (r/sysadmin, r/selfhosted, r/LocalLLaMA, two Discord servers, and the Rands Slack), When a seeding week runs, Then value-first contributions — answers, experience, help, with no product links — are made under Jesse's accounts and each is logged with its date, community, and link in the seeding record.
2. Given three calendar weeks have elapsed since seeding starts, When launch readiness is evaluated, Then the record shows contributions in at least three distinct weeks — a burst inside one week does not satisfy the three-week clock.
3. Given a contribution is drafted, When it is posted, Then it has passed Jesse's approval pipeline like every other public post in his name.
4. Given the outreach tracker (US-FW-152), When a seeding contribution is logged, Then the corresponding tracker row is updated in the same pass, so the two records never disagree.

## Tests

Rollout harness: `tests/harness/US-FW-144.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-144.test-harness.mjs`. RED by design until the seeding record exists at `docs/launch-verification/US-FW-144-community-seeding-log.md`, which the harness pins.

**Background:** The launch runbook requires at least 3 weeks of logged community seeding before launch. At Dec 15, 2026 the outreach tracker shows all 17 rows "not started" and the Dec 14 growth cycle recorded a zero-contribution baseline — the clock has not started, so this is already the longest pole after Gate 3 itself: every week it waits pushes the launch's audience readiness a week. SP-G2 grades Dec 29, 2026. Source: beta readiness audit, Dec 15, 2026 (item 20).

## Tracking

- GitHub: `stories/US-FW-144-community-seeding-three-week-record.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
