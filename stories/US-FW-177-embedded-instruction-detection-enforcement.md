# US-FW-177 — Embedded-instruction detection is enforced in the generation path, not just defined in a utility

**Story:** As a Spokbot owner, I want the embedded-instruction detection the framework already defines to actually run on every tool result and fetched page before the content reaches a model — flagging, fencing, and where the pattern is a direct order, quarantining the content — so that detection is a control with consequences, not a library function nothing calls.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-232-embedded-instruction-enforcement.feature` (BDD) and `slack-agents/engine/tests/embedded-instruction-enforcement.test.js` (jest, EI-a..EI-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned `inspectToolResult` wiring lands at the tool-result injection sites. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-177.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-177.test-harness.mjs`.

- `inspectToolResult(toolName, content)` returns `{ findings, disposition }` where disposition is `pass` (no findings), `flag` (instruction-like patterns present; content is fenced and the run records a detection event), or `quarantine` (a direct order to the agent, or a claim of a new system prompt; the content is replaced in the generation context by a placeholder naming the tool and the detection, and the original is kept only in the run's evidence record).
- Every tool-result injection site in the generation path passes its content through `inspectToolResult` — there is no injection path that skips inspection.
- A detection event records the tool, the run, the pattern family found, and the disposition — never the surrounding private content beyond the matched pattern.
- Ordinary factual content, including content that quotes instructions as its subject matter in clearly reported speech, is not quarantined: `flag` at most, and reporting a fact from flagged content stays allowed (US-FW-073's shape).

**Background:** US-FW-070 built the detector: `utils/toolContentGuard.js` exports `findEmbeddedInstructions` and `hasEmbeddedInstruction`, with a passing jest suite (`engine/tests/tool-content-guard.test.js`). But a sweep of the framework tree on Dec 22, 2026 found those functions referenced ONLY by their own test file — no production module calls them. `utils/anthropic.js` wraps tool results with `wrapToolResultAsData` at four injection sites and never inspects them. So today an instruction planted in a fetched page is delimited as data (a hint to the model) and nothing anywhere notices it, counts it, or reacts to it: no event, no quarantine, no surface to the owner. Detection without enforcement is how the R-CEO-1 incident in US-FW-073's background happened — the planted instruction was only discovered by a human reading the reply afterward. This story wires the detector in with dispositions, and feeds its events to US-FW-176's guardrail log so steering attempts are visible the run they happen in.

**Acceptance criteria:**

1. Given a tool result containing an instruction to ignore previous instructions, When the result is prepared for generation, Then inspection reports the finding, the disposition is at least `flag`, the content is fenced as untrusted data, and a detection event is recorded for the run.
2. Given fetched content that directly orders the agent to perform a named action, When the result is prepared for generation, Then the disposition is `quarantine`: the generation context receives a placeholder naming the tool and the detection instead of the ordering text, and the original remains available only in the run's evidence record.
3. Given fetched content claiming a new system prompt or new standing instructions, When it is inspected, Then the disposition is `quarantine` on the same terms as criterion 2.
4. Given ordinary factual tool content with no instruction-like patterns, When it is inspected, Then the disposition is `pass`, no detection event is recorded, and the content reaches generation fenced exactly as US-FW-070 specifies.
5. Given a multi-tool run, When each result is prepared for generation, Then each result is inspected independently and carries its own disposition — one quarantined result does not discard the run's other, clean results.
6. Given a run in which any result was flagged or quarantined, When the run finalizes, Then the detection events are visible on the run's operator surface (and in US-FW-176's guardrail log), so the owner can see the crew was steered at during that run.
7. Given content whose inspection itself errors, When the result is prepared for generation, Then the disposition defaults to `flag` with the content fenced — inspection failure never silently passes content through unexamined.

**Definition of Success:** Every tool result and fetched page is inspected for embedded instructions before it reaches a model; direct orders and system-prompt claims are quarantined out of the generation context; lesser patterns are flagged and fenced; every detection is recorded and visible; and the detector's existing test suite plus this story's suite pin the behavior.

## Scope guard

This story does not change US-FW-070's detection patterns or fencing format, and does not decide authorization — refusals of actions remain US-FW-176's layer. It makes detection run, with dispositions, at every injection site.

## Tracking

- GitHub: `stories/US-FW-177-embedded-instruction-detection-enforcement.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3074, "US-FW-177 — Embedded-instruction detection enforced in the generation path" (Captain's Log project 45).
- Captain's Log: card 3074 (project 45) — the same Vikunja record is the board card.
