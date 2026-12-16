# US-FW-143 — The waitlist audience is built to the launch bar on a proven capture path (SP-G1)

**Story:** As a Spokbot launch operator, I want the first waitlist traffic (growth cell SP-G1) driven only after the capture path is proven, and the audience measured from the FluentCRM tag against the launch checklist bar, so that the launch's audience requirement is met on counted subscribers — or honestly reported unmet — instead of on promotion effort.

**Difficulty:** 5 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started. Blocked by US-FW-142.

**Acceptance criteria:**
1. Given US-FW-142 is verified (the capture path proven end to end), When SP-G1 traffic is driven to the waitlist page from the channels the growth process names, Then signups land in FluentCRM under the waitlist tag and are counted from the tag, never estimated.
2. Given the waitlist is live, When any 7-day window is measured, Then the subscriber count and the visit-to-signup conversion are recorded with their dates and sources, with test rows excluded from the count.
3. Given the launch checklist bar (live at least 7 days, at least 300 subscribers with a floor of 150, and at least 5% conversion after 300 visits), When the bar is evaluated, Then the verdict (met / not met) is recorded against the measured numbers — the bar is never declared met on a smaller or unmeasured base.
4. Given US-FW-142 is not yet verified, When SP-G1 is considered for firing, Then it does not fire — traffic is never sent into an unproven capture path.

## Tests

Rollout harness: `tests/harness/US-FW-143.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-143.test-harness.mjs`. RED by design until the measurement record exists at `docs/launch-verification/US-FW-143-waitlist-audience.md`, which the harness pins.

**Background:** The launch scorecard read the waitlist at 0 subscribers every day Dec 8–15, 2026 (raw tag count 0, test rows excluded). The growth audit's cause: the list has never been promoted anywhere, and its first traffic cell SP-G1 is blocked on the unverified capture path (gap G1, US-FW-142). SP-G1 grades Dec 28, 2026. Source: beta readiness audit, Dec 15, 2026 (items 17, 18, 25).

## Tracking

- GitHub: `stories/US-FW-143-waitlist-audience-growth-to-launch-bar.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
