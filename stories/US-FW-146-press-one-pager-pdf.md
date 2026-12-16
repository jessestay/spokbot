# US-FW-146 — The press one-pager exists as a PDF next to the press page

**Story:** As a journalist or partner who received the press one-pager, I want it as a downloadable one-page PDF carrying the same content and contact line as the live press page, so that I can file it, forward it, and quote it without depending on the page staying unchanged.

**Difficulty:** 3 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the live press page (spokbot.org/press) whose proof block is limited to claims true today, When the PDF is built, Then the PDF carries the same one-pager content and the same contact line (jesse@staynalive.com) as the page, in the brand layout.
2. Given the built PDF, When it is deployed alongside the press page, Then it is reachable from the press page and opens as a valid one-page PDF.
3. Given Gate 3 results land later (the growth process's State B), When the page's proof block refreshes, Then the PDF is regenerated in the same pass, so page and PDF never disagree.

## Tests

Rollout harness: `tests/harness/US-FW-146.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-146.test-harness.mjs`. RED by design until a PDF exists under `site/press/`, which the harness pins.

**Background:** The press one-pager web page is DONE — fetched live Dec 15, 2026, proof block limited to true-today claims, contact line jesse@staynalive.com shown. The PDF version has been owed since Dec 8, 2026; nothing blocks building the PDF shell now (its proof numbers refresh at State B). It sits on the launch-morning checklist (07:00 press-page read). Source: beta readiness audit, Dec 15, 2026 (items 14, 15).

## Tracking

- GitHub: `stories/US-FW-146-press-one-pager-pdf.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
