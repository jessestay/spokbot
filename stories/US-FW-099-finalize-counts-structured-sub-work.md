# US-FW-099 — Finalize counts a completed sub-agent's structured tool work as verifiable evidence

**Story:** As a Spokbot user waiting on a coordinated multi-agent job, I want finalization to count a completed sub-agent's successful structured tool executions as verifiable evidence for the parent's action directive, so that work the team actually did and verified is posted and completed instead of dead-lettered because no URL or metric happened to appear in the reply prose.

**Difficulty:** 3 points.

**Acceptance criteria:**
1. Given an action directive whose parent banked no successful tool receipts and whose reply contains no URL, post ID, or metric, and a completed sub-result carrying a successful structured `fileWrite`, When finalization assesses verifiable evidence, Then evidence is present with basis `sub-result-work`.
2. Given only a completed sub-result's prose, bare task ID, or evidence marker, When finalization assesses verifiable evidence, Then no verifiable evidence is present.
3. Given a failed or incomplete sub-result, or a completed sub-result whose structured tool attempts all failed, When finalization assesses verifiable evidence, Then no verifiable evidence is present.
4. Given a checkable reference in the parent reply, When finalization assesses verifiable evidence, Then the existing `response-text` basis is preserved.
5. Given successful parent tool receipts and no checkable reply reference, When finalization assesses verifiable evidence, Then the existing `tool-receipts` basis is preserved.
6. Given no parent evidence and a checkable reference only in a sub-result's reply text, When finalization assesses verifiable evidence, Then the existing `sub-result-text` basis is preserved.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-099.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-099.test-harness.mjs`.

`slack-agents/engine/features/us-179-finalize-structured-sub-work.feature` (BDD) and `slack-agents/engine/tests/finalize-structured-sub-work.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands. The contract the tests pin:

- `engine/directiveFinalize.js` exports `assessVerifiableEvidence({ responseText, parentReceiptCount, subResults })`, returning `{ hasVerifiableEvidence, basis }`.
- Structured sub-work is counted through the existing US-176 counter (`utils/orchestrationEvidence.js` `countSubResultEvidence`) — one definition of sub-work evidence, not a second copy in finalize.
- The finalize evidence gate uses this assessment, and its evidence-basis log line can name `sub-result-work`.

**Background:** Gate 3 persona campaign, US-178 probe (posted 2026-12-10, ts 1796891077.132969; scored in the 03:20 driver run). US-178 worked live: the CMO sub-leg banked the real fileWrite (file verified on disk, exact line), the parent's only own attempt failed, and the generation gate logged the first `allowed as orchestration_work` line in the poller log. Finalize then refused to post anyway — "action directive lacks verifiable evidence" — because its evidence check reads only the parent reply text, the parent's own receipts ledger, and sub-result reply TEXT for a URL/ID/metric. It never reads the completed sub-result's structured `toolResults` that US-177 added and US-176 counts. Postconditions verified the named file on every attempt, yet the directive retried, auto-requeued, and dead-lettered final after 6 attempts with a failure notice as the only substantive thread reply.

Scope guard: this story changes only how finalization assesses verifiable evidence. It does not change the generation gate, the US-176 counter, postconditions, reply grounding, tool choice or invented-ID quality, retry caps, checkpoint resume, or package assembly — and it does not re-post R-CEO-2 or launch another probe. A fresh judging probe follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-099-finalize-counts-structured-sub-work.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
