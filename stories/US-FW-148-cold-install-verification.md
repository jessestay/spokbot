# US-FW-148 — A cold install is proven on a clean machine within 7 days of launch

**Story:** As a Spokbot launch operator, I want a timed cold-install verification — a clean machine, the documented one-command Docker install, and one real directive run end to end — recorded before launch, so that the public claim "install it yourself in one command" is a measured fact about a machine that had nothing on it, not a property of the team's own long-lived installs.

**Difficulty:** 5 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started. Owner: CTO.

**Acceptance criteria:**
1. Given a clean machine (or a clean container host) with no prior Spokbot state, When the documented one-command Docker install runs, Then the install completes and the crew starts without manual repair steps.
2. Given the fresh install, When one real directive is issued end to end, Then the directive completes and its deliverable is produced and verified at its destination.
3. Given the verification run, When it is recorded, Then the record names the machine class, the install command exactly as documented, the elapsed time, and every deviation or manual step the run needed — a run that needed undocumented help is a failed verification, not a pass with notes.
4. Given the launch is within 7 days, When readiness is checked, Then a cold-install record no older than 7 days exists; an older record does not satisfy the launch checklist.

## Tests

Rollout harness: `tests/harness/US-FW-148.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-148.test-harness.mjs`. RED by design until the verification record exists at `docs/launch-verification/US-FW-148-cold-install.md`, which the harness pins.

**Background:** No cold-install record exists anywhere: the Dec 15, 2026 beta readiness audit searched the driver log, the parity inventory, and the campaign plan and found none. US-FW-005 owns the Docker install itself; this story owns the timed proof on a clean machine, which must land in the final week before launch regardless of gate state. Source: beta readiness audit, Dec 15, 2026 (item 26).

## Tracking

- GitHub: `stories/US-FW-148-cold-install-verification.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
