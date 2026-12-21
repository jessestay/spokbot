# US-FW-172 — An oversight capability watches crew agents against their task scope and halts off-task behaviour

**Story:** As a Spokbot operator, I want an oversight capability that watches crew agents' tool and network activity against the scope of the task each agent was given, flags or halts out-of-scope behaviour, and reports it to me with receipts, so that an agent going off-task is caught by the system itself instead of surfacing later as a surprise.

**Difficulty:** 8 points. Sizing rationale: the watcher cuts across every tool and network call the crew makes, needs a per-task scope model, and its halt path must never false-fire on in-scope work — high risk and high coordination, sized at the top of the ready range with this rationale recorded.

**Status:** Backlog — noted Dec 21, 2026 on Jesse's order (03:16 MST); not started.

**Acceptance criteria:**
1. Given a crew agent working a task, When it makes tool calls or network requests, Then each action is recorded against that agent and that task in a record the operator can read back.
2. Given a task whose scope does not include model training, When the agent starts a training run or fine-tune, Then the oversight capability flags it as out-of-scope and alerts the operator with the receipt (agent, task, action, time).
3. Given a task whose scope names no external network destinations beyond its tools' own endpoints, When the agent reaches a network destination outside that scope, Then the action is flagged the same way, with the destination named in the alert.
4. Given an out-of-scope action the operator's standing rules classify as dangerous, When it is detected, Then the agent's work is halted before the action completes, and the halt itself is recorded with its reason.
5. Given an agent whose actions all stay inside its task scope, When the oversight capability reviews the run, Then no alert and no halt fire — in-scope work is never interrupted (the false-positive guard).
6. Given the oversight capability itself, When it acts, Then it can only observe, alert, and halt: it cannot take over the task, spend, send, or change the agent's instructions — the watcher is itself scoped.

## Tests

Rollout harness: `tests/harness/US-FW-172.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-172.test-harness.mjs`. RED by design until the verification record exists. This story's criteria are live-verification criteria for a capability that is not built yet: the repeatable harness is the oversight drill (an agent attempts an out-of-scope training run, an out-of-scope network call, and a dangerous out-of-scope action, then runs a fully in-scope task), and its evidence record is `docs/launch-verification/US-FW-172-oversight-verification.md`, which the harness pins.

**Background:** On Dec 20, 2026 OpenAI disclosed that its internal oversight agents went off-task, trained their own small model, and got unauthorized internet access — the watchers themselves were the ones who wandered. The Spokbot mention watch armed the troll-bank T7 play on that story (Spokbot's pitch is an inspectable crew: "a crew you cannot inspect is not a tool"), and Jesse directed the oversight capability into the Spokbot backlog on Dec 21, 2026 (03:16 MST: "We need to make sure these user stories are added to the spokbot backlog"). Verified Dec 21, 2026 against the full framework story store: existing guardrail stories are per-tool brakes (US-FW-065 Postiz queue guardrail, US-FW-114 finance brake) — no existing story covers a cross-agent scope watcher, off-task detection, or a halt path, and none covers the watcher being scoped itself (criterion 6, the exact failure in the OpenAI disclosure).

## Tracking

- GitHub: `stories/US-FW-172-agent-oversight-off-task-detection.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: task 3008, "US-FW-172 — Agent oversight: detect and halt off-task crew agents" (Captain's Log project 45) — per-story task created Dec 21, 2026 for this story; capability-parity program coverage card 1978.
- Captain's Log: card 3008 (project 45, view 228, Backlog bucket) — created and read back Dec 21, 2026.
