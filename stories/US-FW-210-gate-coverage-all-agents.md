# US-FW-210 — Phase 2: gate coverage for every agent and every data class

**Story:** As a Spokbot operator, I want every crew agent's private-data flows — every agent, every gated data class — routed through Worf's gate before the data is processed, so that Jesse's rule covers the whole crew in fact, not only the phase-1 proof flow.

**Difficulty:** 8 points. Sizing rationale: the per-flow wiring is individually small (a client call before a touch), but the sweep spans eleven agents and every private-data touchpoint the US-FW-209 inventory enumerates; the difficulty is completeness and proof — each flow's wiring is pinned by a test, and the sweep is done only when the coverage lint (US-FW-209) passes over the whole tree.

**Tests:** `tests/harness/US-FW-210.test-harness.mjs` (criterion-evidence harness, node:test) — written tests-first (Nov 20 BDD/TDD rule); RED by design until this story is picked up: every check names a file or symbol this story pins, and fails while it does not exist. When the story is built, the harness turns green alongside the per-agent suites it cites (each agent's existing test file gains gate-wiring cases, and `slack-agents/tests/worf-gate-coverage.test.js` from US-FW-209 is the sweep's own proof).

**Background:** Phase 1 of the Worf build (Dec 23, 2026) delivered the gate (US-FW-206), the fail-closed client (US-FW-207), Worf himself (US-FW-205), and one wired flow — postiz-local's credential use — as the proof case. Jesse's rule is not flow-scoped: "All private data in Spokbot should go through worf first before deciding what to do with it" (Dec 23, 2026, 20:40 MST). This story is the sweep that makes the rule true crew-wide: direct-message intake, memory reads and writes that carry private content, credential handling in every hand, personal identifiers in outreach and content flows, private communications the crew relays — each inventoried touchpoint (US-FW-209) gets its gate call, its decision handling (including what redact means for that flow: which fields, stripped where), and its test. Flows whose correct decision handling is genuinely unclear escalate to Jesse as design questions rather than being wired to a guessed behavior.

**Acceptance criteria:**

1. Given the US-FW-209 touchpoint inventory, When this sweep completes, Then every inventoried touchpoint in every agent and hand requests a gate decision through the sanctioned client before processing private data, and the coverage lint passes over the whole tree.
2. Given a flow whose gate decision is redact, When the flow processes the data, Then it applies the decision's named field strippings before the data moves, and a test pins the stripping for that flow — a redact decision a flow ignores is a bypass, and is treated as one.
3. Given a flow whose gate decision is deny or escalate, When the flow runs, Then it stops that processing, surfaces the reason in its reply or log (metadata only), and a test pins the stop.
4. Given the gate is unreachable while the sweep's flows run, When any wired flow reaches its gate call, Then it refuses that processing (the US-FW-207 contract) — the sweep introduces no flow-local fallback, cache of past allows, or retry-until-allow anywhere.
5. Given the sweep is complete, When the gate's audit is sampled, Then decisions exist from every agent that handles private data, across the classes that agent touches — the audit, not a report, is the evidence of coverage.

## Scope guard

This story is FILED, not built, in the Dec 23, 2026 Worf build. It depends on US-FW-209 (the inventory and lint) and must not start by hand-waving the inventory. It does NOT change the gate's policy (US-FW-206) or any agent's non-private behavior, and it does NOT cover cross-instance (Federation) data — that is US-FW-211.

## Tracking

- GitHub: `stories/US-FW-210-gate-coverage-all-agents.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Tests: `tests/harness/US-FW-210.test-harness.mjs` (RED by design until pickup).
- Vikunja: task 3231 (project 2, MACF/Spokbot) — the execution task for this story, cross-linked to the story, the harness, and card 3240.
- Captain's Log: card 3240 (project 45) — this story's card, cross-linked to Vikunja task 3231. Parent context: card 3239 (US-FW-209, the inventory this sweep works from) and card 3236 (US-FW-206, the gate).
