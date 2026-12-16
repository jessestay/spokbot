# US-FW-145 — The finance MCP server connects again: the capability audit's last red goes green

**Story:** As a Spokbot operator, I want the finance MCP server (the first-party server under `hands/servers/finance`) diagnosed and fixed so the team capability audit probes it green, so that Gate 4's capability leg can close with zero reds and no crew role silently loses its finance tools.

**Difficulty:** 5 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the team capability audit, When it probes the finance MCP server, Then the server connects and lists its tools — no MCP -32000 error is returned.
2. Given the fixed server, When the hands-servers suite (`slack-agents/engine/tests/hands-servers.test.js`) runs, Then the finance server's spawn, role-gate, and tools/list checks pass.
3. Given the defect is fixed, When the diagnosis is recorded, Then it names how the defect escaped the existing connectivity coverage (a missing story, a missing criterion, a missing test, or a test that was not run or was ignored) and the regression check that now catches it — Jesse's Dec 14, 2026 diagnosis standard.
4. Given the capability audit runs again after the fix, When its results are read, Then zero capability reds remain — this server was the last of the four Nov 23, 2026 reds (buffer, linkedin, finance, tiktok-research).

## Tests

`slack-agents/engine/tests/hands-servers.test.js` (jest — the first-party hands servers suite, cited by US-FW-016) plus rollout harness `tests/harness/US-FW-145.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-145.test-harness.mjs`. The harness is RED by design until the diagnosis and fix record exists at `docs/launch-verification/US-FW-145-finance-mcp-fix.md`, which the harness pins.

**Background:** The Nov 23, 2026 capability audit carried four reds: buffer, linkedin, the finance MCP server, and tiktok-research. The Dec 15, 2026 team capability audit found Buffer and TikTok Research recovered; the finance server is the only failing server left (MCP -32000). US-FW-016 owns MCP connectivity proof generally; this story owns this specific defect, its escape analysis, and its regression lock-in. Gate 4 leg. Source: beta readiness audit, Dec 15, 2026 (item 11).

## Tracking

- GitHub: `stories/US-FW-145-finance-mcp-server-connectivity-fix.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
