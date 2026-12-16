# US-FW-155 — Jesse's launch day carries a 4-hour block for comment duty

**Story:** As the launch-day presenter (Jesse Stay), I want my launch day to carry a calendar block of at least 4 hours for Hacker News and Reddit comment duty, placed before launch day arrives, so that the launch's highest-leverage hours are protected from every other claim on my day.

**Difficulty:** 1 point.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started. Owner: Jesse (his calendar, his time — a checklist item, not a build).

**Acceptance criteria:**
1. Given a launch date is set, When the launch week is prepared, Then Jesse's calendar carries a block of at least 4 hours on launch day for Hacker News and Reddit comment duty.
2. Given the block exists, When launch morning comes, Then the block is visible on the calendar the launch runbook reads — not only in a note or a message thread.

## Tests

Rollout harness: `tests/harness/US-FW-155.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-155.test-harness.mjs`. RED by design until the block's evidence record exists at `docs/launch-verification/US-FW-155-launch-day-calendar-block.md`, which the harness pins.

**Background:** The Dec 15, 2026 beta readiness audit found no record of a launch-day calendar block. This is the one item on the beta checklist that only Jesse can do, and it can only be placed once a launch date exists. Source: beta readiness audit, Dec 15, 2026 (item 7).

## Tracking

- GitHub: `stories/US-FW-155-launch-day-calendar-block.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
