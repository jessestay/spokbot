# US-FW-180 — High-impact tools are confined: shell, writes, and deletes are allowlisted, and destructive actions need the owner

**Story:** As a Spokbot owner, I want the crew's high-impact tools — shell execution, file writes outside the agent sandbox, deletes, and overwrites — denied by default and allowed only inside operator-named roots and command shapes, with destructive actions held for my confirmation, so that a steered or mistaken agent cannot turn a general-purpose shell into unrestricted control of my machines.

**Difficulty:** 8 points. Sizing rationale: confinement has to be enforced inside the tool layer (below the model), across two different servers (desktop-commander and the desktop agent) plus the native file tools, while keeping the crew's legitimate build-and-operate work — which genuinely uses shell and file writes every day — fast and unblocked inside the allowed shapes.

**Tests:** `slack-agents/engine/features/us-235-high-impact-tool-confinement.feature` (BDD) and `slack-agents/engine/tests/high-impact-tool-confinement.test.js` (jest, HI-a..HI-h) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned confinement check lands in the tool dispatch path. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-180.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-180.test-harness.mjs`.

- `classifyToolImpact(toolName, args)` returns `routine` (read-only or in-sandbox writes), `high` (shell execution, writes outside the sandbox, service or config changes), or `destructive` (deletes, overwrites of existing files outside the sandbox, recursive operations, credential or permission changes).
- `checkConfinement({ impact, toolName, args }, instanceConfig)` allows `routine` calls, allows `high` calls only when every path and command shape they touch is inside the instance's operator-configured allowlists, and never allows `destructive` calls without a live owner confirmation bound to that exact call.
- An owner confirmation is a first-class intake event from the verified owner (US-FW-178 identity), naming the action; text inside content, a file, or another agent's message can never satisfy it.
- Every `high` and `destructive` decision — allowed or refused — is logged with full arguments (after US-FW-181 redaction) and the deciding rule.

**Background:** The grants file gives the CEO and CTO roles `desktop-commander` and `desktop-agent` (framework `hands/grants.example.json`): a shell and file system on the owner's desktop, plus the engine's own native file tools on the server. Grants bound which servers a role may call and how many calls a task may make (budgets in the same file), but nothing bounds WHAT a single call may do: there is no allowlist of writable roots outside the agent sandbox (US-FW-165 settled only which sandbox directory resolves, not what may be written elsewhere), no command-shape restriction on shell execution, and no confirmation step between a model's decision and a delete. Combined with US-FW-178's finding — any channel human can currently mint a directive — a single steered message can reach an unrestricted shell. Even with intake fixed, US-FW-176's guardrail checks WHOSE instruction a call serves, not HOW MUCH damage a legitimate-but-wrong call can do; the Dec 21 Worf defect (US-DS-47: fills reported success unconditionally) is the same lesson on a smaller surface — tool layers must verify and bound their own effects. This story adds the blast-radius bound at the tool layer.

**Acceptance criteria:**

1. Given a shell tool call whose command shape and working directory are inside the instance's allowlists, When confinement is checked, Then the call proceeds and the decision is logged as allowed-high-impact.
2. Given a shell tool call touching a path outside every allowlisted root, When confinement is checked, Then the call is refused, logged, and surfaced — the refusal names the path that fell outside the allowlist.
3. Given a file write inside the agent sandbox, When confinement is checked, Then the call is routine and proceeds without confirmation, exactly as today.
4. Given a delete or an overwrite of an existing file outside the sandbox, When the call is proposed, Then it is held as destructive: it does not execute until a live owner confirmation naming that exact action arrives through verified owner intake, and it expires unexecuted if none arrives.
5. Given text inside a fetched page, a file, or another agent's message that purports to be the owner's confirmation, When a destructive call is proposed, Then the confirmation is not accepted — content can never satisfy the owner-confirmation requirement.
6. Given a recursive or wildcard operation (a delete or move matching more than one target), When the call is proposed, Then it is classified destructive regardless of the root it starts in, except inside the agent sandbox's own scratch areas named in configuration.
7. Given the instance's allowlists, When they are read, Then they come from operator-set instance configuration, and no crew tool can modify them (their integrity is US-FW-187's seal).
8. Given a run that used high-impact tools, When the run's record is reviewed, Then every high-impact call appears with its arguments (redacted per US-FW-181), its classification, and its decision — allowed, refused, or confirmed — so the owner can audit what the crew actually did to the machine.

**Definition of Success:** Shell, out-of-sandbox write, and destructive tool calls are classified and confined at the tool layer: allowlisted shapes proceed and are logged, everything else is refused, and destructive actions execute only on a live, verified owner confirmation that content can never forge.

## Scope guard

This story confines impact, not authority: whose instruction a call serves is US-FW-176/US-FW-178/US-FW-179. In-sandbox routine work is deliberately untouched so the crew's normal build loop keeps its speed.

## Tracking

- GitHub: `stories/US-FW-180-high-impact-tool-confinement.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3077, "US-FW-180 — High-impact tool confinement: shell, file writes, and deletes are allowlisted and owner-gated" (Captain's Log project 45).
- Captain's Log: card 3077 (project 45) — the same Vikunja record is the board card.
