# US-FW-085 — A resumed run never re-sends a history that ends with a finished assistant turn

**Story:** As a Spokbot user waiting on a multi-step job, I want a run resumed from its checkpoint to be handed to the model in a shape it can actually answer, so that a retried job continues its real work instead of burning every attempt on deterministic empty responses.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a checkpoint whose status is terminal (done, cancelled, or permanently_dead), When resume is assessed, Then the assessment is "complete" and no model call is prepared from its history.
2. Given a non-terminal checkpoint whose message history ends with an assistant message, When resume messages are prepared, Then a user-role continuation turn is appended after that assistant message, so the history handed to the model never ends with a finished assistant turn.
3. Given a non-terminal checkpoint whose history ends with a user or tool message, When resume messages are prepared, Then the history is returned unchanged and the assessment is "ready".
4. Given a checkpoint with no messages or a missing history, When resume is assessed, Then the assessment is "ready" and the prepared history is empty (a clean start is never blocked by the guard).
5. Given any prepared resume history, When it is inspected, Then the caller's original checkpoint messages are not mutated (the guard works on a copy).

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-085.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-085.test-harness.mjs`.

`slack-agents/engine/features/us-165-checkpoint-resume-shape.feature` (BDD) and `slack-agents/engine/tests/checkpoint-resume-shape.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/checkpointResumeGuard.js` lands. The contract the tests pin:

- `assessCheckpointResume(checkpoint)` — returns 'complete' for a terminal-status checkpoint, 'needs-continuation' for a non-terminal checkpoint whose history ends with an assistant message, and 'ready' otherwise (including empty/missing history).
- `prepareResumeMessages(checkpoint)` — returns a copy of the history; for 'needs-continuation' it appends `{ role: 'user', content: CONTINUATION_TEXT }` (the exported continuation text, a plain instruction to continue the work from the recorded state); for 'complete' it returns null (no model call may be prepared); the input checkpoint is never mutated.
- `CONTINUATION_TEXT` — the exported continuation instruction string.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 9 (2026-12-07, scored FAILS on execution): every leg rotated rot1–rot3 on empty responses from macf-local-smart / macf-local and the directive dead-lettered FINAL as no_result (park ticket 1670). The 2026-12-07 (05:20) driver diagnosis compared re-run 9's shape against the post-US-163 concurrent probe (small PONG prompts, no tools, no session, single user turn — all passed) and isolated the differing variable by replaying re-run 9's own saved checkpoints through the staging chatTurn path on an idle engine:
- Synthetic shapes all passed: baseline, +session, +tools, +full-size system prompt with tools and session, an identical repeat, and a resumed-style history ending in a USER turn.
- The cco checkpoint history exactly as saved (6 messages, ending with a finished assistant text turn) returned an empty response on macf-local-smart; the same history plus one trailing user turn answered on macf-local-smart.
- The cmo checkpoint history exactly as saved (4 messages, ending with a finished assistant text turn) failed with the exact re-run 9 error — "all models failed for 'smart' [macf-local-smart -> macf-local]: 4 empty response(s), no transport errors" — with no concurrency, no tools, no system prompt, and no session involved.
- The staging Ollama log for re-run 9 shows why rotation cannot save these calls: an identical prompt that empties once re-empties in ~200ms from the engine's prompt cache (cached n_tokens = 1450 of 1451), and Ollama logs the session_id the rotation changes as an invalid option it ignores — the cache is content-keyed, so a byte-identical resend is the same generation problem, not a new attempt.
- Code: `checkpointStore.buildResumeState` copies messages without regard to status or trailing role, and `generateWithTools` (utils/anthropic.js) resumes any valid checkpoint — including the cmo/cco checkpoints re-run 9 left in terminal 'done' status with assistant-ending histories — and hands the history straight to chatTurn. A history ending in a finished assistant turn renders a chat prompt whose next token is the end token with near-certainty on the local models: the conversation already looks complete.

Scope guard: this story covers the resume-shape guard only (terminal checkpoints are not re-driven; non-terminal assistant-ending histories gain a continuation turn before the model sees them). It does not change chatTurn's leg rotation, the US-163 gate, or US-160 compaction/fail-fast, and it does not re-post R-CEO-2 — re-run 10 follows only after this fix lands and verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-085-checkpoint-resume-shape.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
