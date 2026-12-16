# US-FW-153 — The launch demo video is recorded against the passing product and verified claim by claim

**Story:** As a prospective Spokbot user watching the launch demo, I want a demo video recorded against the product that actually passed Gate 3, with every claim it makes shown on screen, so that what I see is what I will get when I install it.

**Difficulty:** 8 points. Sizing rationale: a produced video plus a claim-by-claim verification pass, against a product whose final form is unknown until Gate 3 passes twice; the video also unblocks two downstream assets (the Product Hunt listing's video, US-FW-154, and the press page's demo link).

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started. Blocked by Gate 3 (two consecutive R-CEO-2 passes).

**Acceptance criteria:**
1. Given Gate 3 has passed twice consecutively, When the demo is recorded, Then every claim the video makes is demonstrated by the passing crew on screen — no claim is narrated that the recording does not show.
2. Given the recorded demo, When it is verified claim by claim against the product, Then each claim is marked shown or cut — a claim that cannot be shown is removed from the video, never left standing as narration.
3. Given Gate 3 has not passed, When the demo is scheduled, Then it is not recorded — a demo filmed against a failing crew would be untrue, and shipping it is a launch defect, not a head start.

## Tests

Rollout harness: `tests/harness/US-FW-153.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-153.test-harness.mjs`. RED by design until the claim-by-claim verification record exists at `docs/launch-verification/US-FW-153-demo-video.md`, which the harness pins.

**Background:** The growth process's State C is explicit: the demo is filmed only against the passing crew, so the demo is true (gap G5). It is Gate 3 dependent by design and blocks the Product Hunt listing's video asset and the press page's demo link. Source: beta readiness audit, Dec 15, 2026 (item 4).

## Tracking

- GitHub: `stories/US-FW-153-launch-demo-video.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
