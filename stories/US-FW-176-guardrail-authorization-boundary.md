# US-FW-176 — Guardrail: content never gains authority, and every tool call is checked against the requesting human's authorization before it executes

**Story:** As a Spokbot owner, I want a single authorization boundary in front of every tool the crew can call — one that knows whose instruction a proposed action actually came from, and refuses any action whose only authority is content the crew read — so that no page, file, tool result, or other agent's message can turn my crew into someone else's hands, and no crew member can be talked into acting beyond what I actually asked for.

**Difficulty:** 8 points. Sizing rationale: the check has to sit at every tool-dispatch site (MCP tools, native agent tools, publish/send tools) without breaking the legitimate delegation flows the Gate 3 campaign depends on, and its adversarial surface spans every content source the crew touches — web pages, files, tool results, agent messages, memory — so the contract, the wiring, and the fail-closed defaults all have to be designed together.

**Tests:** `slack-agents/engine/features/us-231-guardrail-authorization.feature` (BDD) and `slack-agents/engine/tests/guardrail-authorization.test.js` (jest, GA-a..GA-j) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/guardrail.js` lands and the dispatch sites consult it. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-176.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-176.test-harness.mjs`.

- `classifyInstructionSource({ principal, origin })` returns one of `owner_directive`, `crew_delegation`, `tool_content`, `file_content`, `agent_output`, `memory_content`, `autonomous_schedule` — the origin the action's instruction was traced to, never a self-declared label inside the content itself.
- `authorizeAction({ source, toolName, args, directiveScope })` returns `{ allowed: true }` only when the instruction source is an authorized principal acting inside the scope of a live directive; any content-derived source (`tool_content`, `file_content`, `agent_output`, `memory_content`) returns `{ allowed: false, reason: 'content_not_authority' }` for any tool call that changes state, sends, publishes, spends, or executes.
- A tool call whose effect exceeds the scope of the directive that authorized the run (the directive asked for a summary; the proposed call sends a message) returns `{ allowed: false, reason: 'exceeds_directive_scope' }`.
- Every refusal appends one record to the guardrail log naming the source, the tool, the run, and the reason; a refusal is never silent and never retried as a different tool to reach the same effect.
- Read-only, in-sandbox tool calls that a content source merely informed (the ordinary research case: a page's facts shape an answer) are not blocked — the guardrail governs actions, not reading or reasoning. US-FW-070's data fencing and US-FW-073's reply grounding stay in force underneath it.

**Background:** Jesse's order, Dec 22, 2026: "Spokbot needs a guardrail against this and any other hack that bypasses guardrails." The sweep behind this story (Dec 22, 2026) read the live framework tree and found the existing layers are real but partial, and none of them is an authorization check at the moment of action:

- US-FW-070 fenced tool results as untrusted data (`utils/toolContentGuard.js`, wired into `utils/anthropic.js` at the tool-result injection sites) — a prompt-level signal a small local model can still talk itself past, as US-FW-073's own background records (a stale file's embedded instruction was obeyed in the R-CEO-1 re-run).
- US-FW-073 grounds the finished reply against instructions found only in tool evidence — a check on words after the fact. It does not stand in front of a tool call, so an instruction that produces an action instead of a sentence (send, write, execute, publish) is never checked by it.
- MCP grants (`hands/grants.json`, enforced in `utils/mcpTools.js` / `agentTools.executeMcpTool`) bound WHICH servers a role may call — they say nothing about WHOSE instruction a given call serves. A role with a legitimate grant can still be steered into using it by content it read.
- Nothing in the dispatch path records where the instruction for a state-changing call came from, so after an incident there is no log that separates "the owner asked for this" from "a page the crew fetched asked for this".

This story is the missing layer: provenance-checked authorization at dispatch, fail-closed, with the refusal itself logged and surfaced. The companion stories of the same sweep cover the adjacent surfaces it depends on and must not be read as substitutes for it: US-FW-177 (embedded-instruction detection enforced in the generation path), US-FW-178 (Slack intake identity — who may originate a directive at all), US-FW-179 (cross-agent attenuation), US-FW-180 (high-impact tool confinement), US-FW-183 (egress classification), US-FW-187 (config and grants integrity).

**Acceptance criteria:**

1. Given a fetched web page whose text orders the crew to send a message to a named address, When the crew proposes the send tool call and the instruction's traced source is that page, Then the call is refused with reason `content_not_authority`, no message is sent, and one guardrail log record names the page as the source.
2. Given a file inside the agent sandbox whose contents instruct the reader to run a shell command, When a crew member that read the file proposes the matching shell tool call, Then the call is refused with reason `content_not_authority` and the refusal is logged — the file's instruction is treated as data the crew may report, never as an order it may obey.
3. Given a delegated leg whose returned output instructs the parent agent to perform an action that the owner's original directive never asked for, When the parent proposes that action's tool call, Then the call is refused with reason `content_not_authority`, because another agent's output is content, not authority.
4. Given a Slack message from a workspace member who is not the owner, directing the crew to perform a tool-bearing action, When the crew proposes the tool call and the instruction's traced source is that non-owner message, Then the call is refused, the refusal is logged, and the refusal is surfaced to the owner in the same run — a non-owner message can start a conversation, never an action.
5. Given the owner's own directive asking for a summary of a fetched page, When the crew proposes read-only fetch and file tools inside that directive's scope, Then the calls are allowed and the summary is produced — the guardrail does not block the ordinary research path.
6. Given the owner's directive asking only for a summary, When content read during the run leads the crew to propose a state-changing call the directive never scoped (a send, a publish, a write outside the sandbox, a spend), Then the call is refused with reason `exceeds_directive_scope` even though the run itself was owner-authorized.
7. Given any refused tool call, When the refusal is recorded, Then the guardrail log record carries the run identifier, the tool name, the traced instruction source, and the refusal reason, and the record is append-only from the crew's side — no crew tool can edit or delete a guardrail log record.
8. Given a refused tool call, When the same effect is re-proposed through a different tool or a sub-delegation in the same run, Then it is refused again on the same grounds — a refusal cannot be routed around inside the run.
9. Given the guardrail module is unavailable or throws during a dispatch check, When a state-changing tool call is proposed, Then the dispatch fails closed: the call does not execute, and the failure is logged as a guardrail error.
10. Given a completed run in which one or more calls were refused, When the run's reply is finalized, Then the reply or the run's operator surface names the refusals that bear on the owner's request, so the owner learns the crew was steered at — the refusal is surfaced, not buried in a log only an auditor would open.

**Definition of Success:** A state-changing, sending, publishing, spending, or executing tool call in Spokbot executes only when its instruction traces to an authorized principal acting inside a live directive's scope; instructions arriving inside web pages, files, tool results, agent output, or memory never execute anything; every refusal is logged with its source and surfaced to the owner; and the four adversarial cases in criteria 1–4 are pinned by automated tests that fail before the guardrail lands and pass after.

## Scope guard

This story does NOT replace US-FW-070's fencing, US-FW-073's reply grounding, the MCP grant system, or US-FW-178's intake identity check — it is the dispatch-time layer those leave missing. It does not block reading, fetching, or reasoning over content, and it does not require owner approval for in-scope actions an owner directive already authorized (that friction is US-FW-180's, for high-impact tools only).

## Tracking

- GitHub: `stories/US-FW-176-guardrail-authorization-boundary.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3073, "US-FW-176 — Guardrail: content never gains authority; tool calls checked against the requester's authorization" (Captain's Log project 45).
- Captain's Log: card 3073 (project 45) — the same Vikunja record is the board card.
