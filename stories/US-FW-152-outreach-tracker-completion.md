# US-FW-152 — Every launch-week outreach row carries an owner and a date (Process P2)

**Story:** As a Spokbot launch operator, I want every row of the launch outreach tracker to carry a named owner, a date, and a truthful state, so that the launch week's community and press work can be run from the tracker without re-asking who owes what by when.

**Difficulty:** 2 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the launch outreach tracker, When every launch-week row is read, Then each row carries a named owner and a date — no blank owner or date cells remain.
2. Given a row whose pitch or contribution is drafted but not sent, When the tracker is read, Then its state says so plainly (drafted, not sent) and names the approval step it waits on.
3. Given the tracker is cited in a launch review, When any row's state is reported, Then it matches the live evidence — sent items carry their send record, and unsent items are never reported sent.

## Tests

Rollout harness: `tests/harness/US-FW-152.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-152.test-harness.mjs`. RED by design until the completion record exists at `docs/launch-verification/US-FW-152-outreach-tracker.md`, which the harness pins.

**Background:** The outreach tracker has existed since Dec 8, 2026, but the Dec 15, 2026 beta readiness audit found Process P2 only PARTIAL: owners and pitch dates are still blank on the launch-week rows, and all 17 seeding rows read "not started" (the seeding work itself is US-FW-144). Source: beta readiness audit, Dec 15, 2026 (item 22).

## Tracking

- GitHub: `stories/US-FW-152-outreach-tracker-completion.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
