# US-FW-154 — The Product Hunt launch is scheduled for 00:01 PT on launch day, assets in the night before

**Story:** As a Spokbot launch operator, I want the Product Hunt listing scheduled for 00:01 PT on launch day with every asset submitted the night before, so that launch day opens on the largest discovery surface with nothing left to upload under time pressure.

**Difficulty:** 3 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started. Needs a launch date (Gate 3 passed, then Jesse's call).

**Acceptance criteria:**
1. Given a launch date is set, When the night before launch arrives, Then the Product Hunt listing is scheduled for 00:01 PT on launch day with all assets submitted — gallery, description, and the demo video from US-FW-153.
2. Given the listing is scheduled, When its assets are read back, Then every asset matches the launch bank's final text and the proof numbers true at State B — no placeholder copy and no stale numbers.
3. Given no launch date exists, When this story is reviewed, Then it stays backlog — nothing is scheduled against a date that has not been set.

## Tests

Rollout harness: `tests/harness/US-FW-154.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-154.test-harness.mjs`. RED by design until the scheduling record exists at `docs/launch-verification/US-FW-154-product-hunt.md`, which the harness pins.

**Background:** Not started at Dec 15, 2026: the listing needs a launch date, which needs Gate 3 passed twice and Jesse's call on the day. The tier-3 pitch drafts staged in the launch bank finalize at the same State B moment against real gate numbers. Source: beta readiness audit, Dec 15, 2026 (items 6, 21).

## Tracking

- GitHub: `stories/US-FW-154-product-hunt-launch-scheduling.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
