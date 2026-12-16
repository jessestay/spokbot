# US-FW-149 — The README star-ask conflict is settled by read-back, and the ask ships if it is missing

**Story:** As a Spokbot launch operator, I want the two conflicting records about the README star ask settled by reading the repository itself — and the ask added if it is genuinely absent — so that the launch's cheapest growth surface is either really in place or really scheduled, and no record claims a shipped asset that does not exist.

**Difficulty:** 2 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the conflicting records (the launch runbook: the star ask was merged Dec 8, 2026, commit 96d98fcd, and read back; the growth process: gap G4, the ask never shipped), When the canonical repository README's top section is read back at the source, Then the verdict — ask present or ask absent — is recorded from that read-back, not from either record.
2. Given the verdict is "absent", When the settlement lands, Then the star ask is added to the README top section in the launch bank's approved wording and read back in place.
3. Given the verdict is recorded, When the growth process and the runbook are next updated, Then the stale record is corrected so the two sources agree, and the settlement record names which one was wrong.

## Tests

Rollout harness: `tests/harness/US-FW-149.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-149.test-harness.mjs`. RED by design until the settlement record exists at `docs/launch-verification/US-FW-149-readme-star-ask.md`, which the harness pins.

**Background:** The runbook records the README top section and star ask as merged and read back on Dec 8, 2026; the growth process lists the same ask as gap G4, never shipped. One of the two records is stale — a short read-back settles it. Preliminary evidence gathered while noting this story (Dec 15, 2026): a text search of the framework tree's README.md finds no star-ask wording (the matches are "start" and "restart" only), which points toward G4 being the live truth for this tree — but the settlement must read the canonical repository README the runbook's commit names before concluding. Source: beta readiness audit, Dec 15, 2026 (item 28).

## Tracking

- GitHub: `stories/US-FW-149-readme-star-ask-settlement.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
