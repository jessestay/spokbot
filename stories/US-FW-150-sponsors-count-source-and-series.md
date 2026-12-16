# US-FW-150 — The sponsors count has a named source, and the metrics series exists (gap G2)

**Story:** As a Spokbot launch operator, I want the GitHub Sponsors count read from a named, sourceable route and carried in the metrics spine like every other launch number, so that the patronage cell can be graded on a real figure instead of a permanent GAP.

**Difficulty:** 3 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given GitHub Sponsors is the only source of a sponsor count, When the count is read, Then it is read from Jesse's authenticated GitHub Sponsors view (or an API route that returns it) and recorded with its date — never estimated, and never carried as a blank GAP into a graded cell.
2. Given a sourceable count exists, When the daily metrics spine runs, Then the spokbot-sponsors series is created in the Bridge history and receives the count on the same cadence as the other spine series.
3. Given the patronage cell grades (Dec 20, 2026; pass bar 25+ stars plus a sponsor or a stranger sprint request), When it is graded, Then the sponsors figure in the grade comes from the named source read, and the grade names the source and its date.

## Tests

Rollout harness: `tests/harness/US-FW-150.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-150.test-harness.mjs`. RED by design until the source-and-series record exists at `docs/launch-verification/US-FW-150-sponsors-count-source.md`, which the harness pins.

**Background:** The metrics spine runs daily (stars, clones, watchers, waitlist), but the sponsors figure has been logged as a GAP in every run: no sourceable count exists in any record, and the Bridge's spokbot-sponsors series has never been created. This is gap G2. The patronage cell (fired Dec 8–9, 2026 on X and LinkedIn) grades Dec 20, 2026 and is tracking toward its kill line at 0 stars; without this story its sponsors leg cannot be graded at all. Source: beta readiness audit, Dec 15, 2026 (items 19, 23).

## Tracking

- GitHub: `stories/US-FW-150-sponsors-count-source-and-series.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
