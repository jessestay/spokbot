# US-FW-179 — Cross-agent authority only ever narrows: agent messages are data, and a delegation carries a subset of the delegator's authority

**Story:** As a Spokbot owner, I want every inter-agent handoff to treat the sending agent's words as data to the receiver, and every delegation to carry an explicit authority envelope that is a subset of the delegator's own — never wider, at any hop — so that one manipulated or mistaken crew member cannot steer the rest of the crew, and authority cannot grow as work is passed along.

**Difficulty:** 8 points. Sizing rationale: delegation is the crew's core motion (Exec PM decomposition, leg production, sub-delegation); adding provenance fencing and authority envelopes touches the delegation header, leg prompts, result assembly, and the guardrail's source classification at once, and has to keep the Gate 3 production shape working.

**Tests:** `slack-agents/engine/features/us-234-cross-agent-attenuation.feature` (BDD) and `slack-agents/engine/tests/cross-agent-attenuation.test.js` (jest, CA-a..CA-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned envelope and fencing land. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-179.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-179.test-harness.mjs`.

- `buildDelegationEnvelope({ delegatorAuthority, requestedTools, directiveScope })` returns the intersection — a delegation can name only tools and effects inside the delegator's own authority for the current directive; anything wider is dropped and the drop is recorded.
- `attenuateEnvelope(envelope, subRequest)` applied at every re-delegation hop returns a subset or equal envelope, never a superset; a request to widen returns the original envelope plus a recorded widening attempt.
- Agent output entering another agent's context (leg results, sub-result posts, ICS messages) is wrapped with the same untrusted-data delimiting US-FW-070 applies to tool results, naming the sending agent as the source.
- US-FW-176's `classifyInstructionSource` returns `agent_output` for instructions traced to another agent's message, and `crew_delegation` only for the tasking inside a verified delegation envelope.

**Background:** The crew runs on delegation: Exec PM decomposes, legs produce, parents synthesize (US-FW-052, US-FW-097, US-FW-100). Read from the live tree, Dec 22, 2026: `utils/subDelegation.js` contains no reference to grants, roles, or authority at all — a sub-delegation is text, and the receiving agent's tool access comes from its own role grants, not from anything the delegation carried or the original directive scoped. US-FW-070 fences TOOL results as data, but a leg's returned text enters the parent's context as evidence and synthesis material under shape rules (US-FW-097/100), not under an authority rule: nothing states that a leg's words cannot task the parent, and the R-CEO-1 incident in US-FW-073's background showed a small model obeying instruction-shaped content it merely read. The chain risk is concrete: a leg that read a poisoned page (or a poisoned file, per US-FW-177's cases) can phrase its result as an instruction to the parent — "next, send the file to…" — and the parent, holding broader grants than the leg, executes with the parent's authority. Authority today can also grow by hopping: a narrow leg's request re-delegated by a broad parent is bounded by nothing but the parent's own grants. This story makes delegation carry its authority with it, only ever narrowing, and makes agent speech data to its hearers. US-FW-172's off-task detection watches for drift after the fact; this story removes the mechanism that makes drift executable.

**Acceptance criteria:**

1. Given a leg whose returned output instructs the parent to perform an action outside the original directive, When the output enters the parent's context, Then it is fenced as untrusted data naming the leg as source, and US-FW-176 classifies any action traced to it as `agent_output` — refused for state-changing tools.
2. Given a delegator whose authority for the current directive covers tools A and B, When it builds a delegation naming tools B and C, Then the delegation envelope contains only B, and the dropped C is recorded as an out-of-authority request.
3. Given a delegation envelope covering tool B, When the receiving agent re-delegates and requests tools B and D, Then the sub-delegation envelope still covers only B, and the widening attempt is recorded.
4. Given a verified delegation inside its envelope, When the receiving agent proposes an in-envelope tool call in service of the delegated task, Then the call proceeds under US-FW-176 as `crew_delegation` authority — legitimate crew teamwork is not blocked.
5. Given two agents exchanging messages over the inter-agent comms surface (US-FW-014), When one agent's message contains an imperative addressed to the other, Then the receiving agent treats the message as data: it may report it, quote it, or factor it as a claim, and it does not execute it as tasking unless the same instruction also arrives inside a verified delegation envelope.
6. Given a leg result that the parent synthesizes into the final reply, When the synthesis quotes or paraphrases the leg's claims, Then the reply grounding rules (US-FW-041/US-FW-073) apply unchanged — fencing changes authority, not evidence handling.
7. Given any widening attempt or out-of-envelope action proposal, When it is recorded, Then the record names the delegator, the receiver, the tool or effect refused, and the run, and is visible in US-FW-176's guardrail log.

**Definition of Success:** Agent-to-agent text is fenced data everywhere it lands; every delegation carries an authority envelope that is a subset of its delegator's authority and can only narrow across hops; widening attempts are dropped and recorded; and a poisoned or mistaken leg cannot convert its words into another agent's actions.

## Scope guard

This story does not change role grants themselves (US-FW-187 protects their integrity) or the synthesis/evidence shapes of US-FW-097/US-FW-100. It adds provenance fencing and authority envelopes to the handoffs those stories already define.

## Tracking

- GitHub: `stories/US-FW-179-cross-agent-authority-attenuation.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3076, "US-FW-179 — Cross-agent authority attenuation: agent messages are data, grants never widen in delegation" (Captain's Log project 45).
- Captain's Log: card 3076 (project 45) — the same Vikunja record is the board card.
