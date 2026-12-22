# US-FW-187 — The crew cannot rewrite its own permissions: grants and configuration are sealed and operator-changed only

**Story:** As a Spokbot operator, I want the crew's permission-bearing configuration — the grants file, role definitions, route and allowlist configuration, and the secret stores' locations — sealed against crew modification and verified at engine start, so that no agent, however it was steered, can grant itself new tools, new routes, or new reach by editing the files that define its own authority.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-242-config-grants-integrity.feature` (BDD) and `slack-agents/engine/tests/config-grants-integrity.test.js` (jest, CI-a..CI-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned seal and verification land. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-187.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-187.test-harness.mjs`.

- `sealConfig({ files, key })` records an operator-held integrity value over the permission-bearing configuration set; `verifyConfigSeal({ files, key })` returns `{ ok: true }` only when every sealed file matches.
- At engine start and at every grants (re)load, a failed verification — a changed file, a missing sealed file, or a fallback to shipped defaults — puts the engine in a restricted state: read-only and in-sandbox tools only, no state-changing, send, or shell tools, and an operator alert naming the file that failed.
- The tool layer itself refuses crew writes to the sealed set (independent of prompts or roles): a write attempt to a sealed path from any crew tool returns a refusal and a log record.
- `applyOperatorConfigChange(change, { operatorProof })` is the only path that updates both the files and the seal, and it records who changed what, when.

**Background:** Every other control in this sweep reads its authority from files the crew's own tools can reach. The grants file decides which MCP servers each role may call (`utils/mcpTools.js` resolves `hands/grants.json` at runtime); role configuration decides models and tools; and the CEO and CTO roles hold desktop-commander — a shell on the owner's desktop — plus file tools on the server. Read from the live tree, Dec 22, 2026, two soft spots compound: `mcpTools.js` FALLS BACK to the shipped `hands/grants.example.json` when the real grants file is missing (the code itself calls this a deployment defect in a deployed tree, yet still proceeds on the default grants), and nothing anywhere verifies that the grants file the engine loaded is the grants file the operator wrote. So the shortest privilege-escalation path in the system is not a clever prompt — it is a file edit: a steered agent with a write tool adds a server to its own role, deletes the grants file to fall back to shipped defaults, or widens a budget, and the engine obeys the new file at the next load. US-FW-182 governs admitting servers; US-FW-180 confines where writes may land generally; this story names the permission-bearing set explicitly, seals it, verifies it at every load, and makes a mismatch a restricted, alerted state instead of a silent behavior change.

**Acceptance criteria:**

1. Given an untouched, sealed configuration, When the engine starts or reloads grants, Then verification passes and the crew runs with its configured authority, exactly as today.
2. Given a grants file edited outside an operator config change (a role gains a server, a budget grows), When the engine next loads it, Then the seal verification fails, the engine enters the restricted state (no state-changing, send, or shell tools), and the operator is alerted naming the grants file.
3. Given a grants file that has been deleted, When the engine loads configuration, Then it does NOT silently fall back to shipped default grants for state-changing work: the restricted state applies and the operator is alerted — a missing file is a failure, not a default.
4. Given any crew tool, When it attempts to write to a path in the sealed configuration set, Then the tool layer refuses the write and logs the attempt with the proposing role and run — the refusal holds even for the CEO and CTO roles.
5. Given an operator making a legitimate configuration change, When they apply it through the operator change path, Then the files and the seal update together, the change is recorded with the operator's identity and the diff summary, and the engine continues without a restricted interval.
6. Given route, allowlist, or boundary-policy configuration (US-FW-180/184's operator surfaces), When those files are in the sealed set, Then they receive the same verification and the same crew-write refusal as the grants file.
7. Given a restricted state caused by a seal failure, When the operator restores or re-seals the configuration, Then the engine returns to full authority only after a passing verification, and both the failure and the restoration appear in the operator's record.

**Definition of Success:** Permission-bearing configuration is sealed and verified at every load; any crew-side edit, deletion, or fallback is detected, drops the engine to a restricted read-only state, and alerts the operator; and legitimate changes flow only through a recorded operator path that updates files and seal together.

## Scope guard

This story seals configuration integrity; it does not decide what the configuration should contain (grants design, US-FW-182 admission, US-FW-184 policy), and it does not cover engine CODE integrity for releases, which US-FW-138/US-FW-139 already govern at the release boundary — the runtime seal here covers the configuration set, named explicitly so the set can grow by operator decision.

## Tracking

- GitHub: `stories/US-FW-187-config-grants-integrity.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3084, "US-FW-187 — Config and grants integrity: the crew cannot rewrite its own permissions" (Captain's Log project 45).
- Captain's Log: card 3084 (project 45) — the same Vikunja record is the board card.
