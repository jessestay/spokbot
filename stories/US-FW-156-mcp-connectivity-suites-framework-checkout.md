# US-FW-156 — The MCP connectivity suites run from a framework-only checkout

**Story:** As a contributor working from a fresh framework checkout, I want the seven MCP connectivity suites to resolve their grants configuration from inside the framework tree, so that the framework's own test gate can run end to end without the legacy tree sitting next to it — and so a green suite is never confused with proof about the live instance.

**Difficulty:** 5 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given a framework-only checkout (no legacy tree present), When the seven MCP connectivity suites run, Then they resolve their grants configuration from inside the framework tree — a test grants fixture derived from `hands/grants.example.json` — instead of failing on a missing `hands/grants.json`.
2. Given the fixture route is used, When a suite asserts a server is defined in grants and granted to at least one role, Then it asserts against the fixture, and the suite's output distinguishes fixture-verified facts from live-instance facts.
3. Given the live instance runs the same suites, When they run there, Then they read the live grants.json exactly as today — US-FW-016's behavior is unchanged.

## Tests

The seven suites themselves — `slack-agents/engine/tests/mcp/*.connectivity.test.js` (jest) — plus rollout harness `tests/harness/US-FW-156.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-156.test-harness.mjs`. The harness is RED by design until the fixture-resolution record exists at `docs/launch-verification/US-FW-156-mcp-checkout-fixture.md`, which the harness pins.

**Background:** The Dec 15, 2026 full regression sweep (Lane B, Group 4) found all 7 MCP connectivity suites — 17 tests — failing on `Cannot find module '…/framework/hands/grants.json'`: the framework tree carries only `hands/grants.example.json`, and the live grants.json lives in the legacy tree. The suites cannot pass in a framework-only checkout, which is exactly the checkout a future contributor gets. US-FW-016 owns the connectivity proof itself; US-FW-001 owns the rule that the framework tree must not depend on live-instance files; this story owns the fixture route that reconciles the two. Source: regression sweep failure map, Dec 15, 2026 (Group 4).

## Tracking

- GitHub: `stories/US-FW-156-mcp-connectivity-suites-framework-checkout.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
