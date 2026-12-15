# US-FW-084 — Package content integrity: schema narration is a gap in every sub-result shape, and package receipts name only tools that succeeded

**Story:** As a Spokbot user reading a team package, I want schema-narration legs reported as explicit gaps even when they arrive in the live relay sub-result shape, and the package's receipts line to name only tools with a successful receipt in the run ledger, so that the assembled package never presents tool-setup chatter as the work or a failed tool call as evidence.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed sub-result in the live relay shape (`{ agentId, result: { completed: true, response } }`) whose response is tool-schema narration in the re-run 8 form ("I have loaded the full argument schema for the tool …"), When `isUsableSubResult` runs, Then it returns false.
2. Given an assembled package whose expected CCO leg produced only that schema narration, When `assembleTeamPackage` runs, Then the CCO leg is an explicit gap, `complete` is false, and no narration text appears as package content.
3. Given a run ledger receipt in the engine receipts shape (`{ tool, status: 'error' }`, no `ok` field) for a tool, When `assembleTeamPackage` builds its receipts line, Then that tool is NOT named; and Given a receipt with `status: 'ok'`, Then the tool IS named.
4. Given a receipt with `ok: false` for a tool and a receipt with `ok: true` for another, When the receipts line is built, Then only the ok tool is named (a failed receipt backs nothing, in either receipt shape).

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-084.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-084.test-harness.mjs`.

`slack-agents/engine/features/us-164-package-content-integrity.feature` (BDD) and `slack-agents/engine/tests/package-content-integrity.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the fix lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- The narration detection in `isUsableSubResult` / `normalizeSubResult`'s consumer path covers the schema-narration phrasings the live model actually produces — "loaded the full argument schema for the tool X", "the schema requires …", and planned use of the loaded schema — in BOTH sub-result shapes (the story/test shape and the live relay shape `{ result: { completed, response, receipts } }`).
- `okToolNames` (the receipts-line builder inside `assembleTeamPackage`) treats a receipt as ok ONLY when it affirmatively succeeded: `ok === true` or `status === 'ok'`. A receipt with `status: 'error'` / `'failed'`, or `ok: false`, or no affirmative success marker at all, never contributes its tool name.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3), re-run 8, scored FAILS on plan §2 final-package content quality 2026-12-06 (21:20 driver run). US-FW-082 / US-162 assembly was live-proven in that run — decomposition, in-thread milestones, and the final reply being the assembled package all held for the first time — but package content quality failed twice over. (1) The included CCO leg was tool-schema narration ("I have loaded the full argument schema for the tool vikunjaComment…") with "gaps: none" instead of an explicit gap, and it contains no draft at all: US-FW-081's narration patterns match "I have loaded the schema" and "schema for the X tool", but the live phrasing is "loaded the full argument schema for the tool X", which matches neither, so the leg passed the per-sentence narration proportion check. (2) The package's "Receipts: vikunjaComment" line cited a tool whose only execution in the window failed (vikunjaComment with taskId 12345 → fail): `okToolNames` accepts any receipt whose `ok` field is not explicitly false, but the engine's real receipt ledger (`engine/receipts.js`, see `utils/receiptSummary.js`) records `{ tool, status: 'ok' | 'error' }` with NO `ok` field — so an error receipt reads as `ok === undefined` and is counted as success. A third re-run 8 defect — the CRO leg's fabricated example.com source links (ungrounded sourcing inside package content) — is NOT in this story's scope; it stays queued as its own fix-loop candidate.

## Tracking

- GitHub: `stories/US-FW-084-package-content-integrity.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
