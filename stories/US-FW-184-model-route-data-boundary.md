# US-FW-184 — Model routes respect the data boundary: a fallback never silently moves a payload off the owner's network

**Story:** As a Spokbot owner, I want every model route classified by where the payload goes — local or off-network — with per-role data-boundary policy, operator-only route changes, and allowlisted endpoints, so that Spokbot's local-first promise is enforced by the router itself and a timeout, a fallback, or a config edit can never quietly start sending my data to a cloud model.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-239-model-route-boundary.feature` (BDD) and `slack-agents/engine/tests/model-route-boundary.test.js` (jest, MR-a..MR-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned boundary check lands in the model router. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-184.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-184.test-harness.mjs`.

- `classifyRoute(routeConfig)` returns `local` (the model runs on the owner's own machines or network) or `cloud` (the payload leaves the owner's network), derived from the endpoint's configured class — an endpoint not present in the operator's endpoint allowlist classifies as `cloud` and is treated as untrusted for boundary purposes.
- `checkRouteBoundary({ role, fromRoute, toRoute, policy })` allows a mid-run or fallback move only within the same class or toward `local`; a `local` → `cloud` move is allowed only when the role's operator-set policy explicitly permits cloud for that role, and every such move is logged with both routes and the reason (timeout, error, operator switch).
- Route and policy configuration is operator-set instance configuration; no crew tool can change a route, an endpoint, or a boundary policy (integrity sealed under US-FW-187).

**Background:** Spokbot's founding promise is local-first: data stays on the owner's network, models are the owner's choice (positioning record, and the Dec 20, 2026 route decision that moved the default route to a local 3B model by operator decision). The machinery is route-rich: `utils/modelRouter.js`, `utils/litellm.js`, `utils/localModelGate.js`, per-role model configuration (US-FW-053/057/062), and a gateway in front. US-FW-170 fixed the TIME behavior of fallbacks — a leg may not stack fallback attempts past its deadline. Nothing fixes the DATA behavior: a fallback from a local route to a cloud route is, in data terms, an export — the full payload, including whatever the run read, leaves the owner's network to a third party — and today no component classifies routes, no policy says which roles may ever send payloads off-network, and route endpoints are configuration values with no allowlist, so a repointed endpoint (by error, by a steered config edit, or by a compromised dependency) receives the crew's traffic silently. The Gate 3 campaign's own history shows routes being switched under pressure to make runs pass; the boundary is exactly the thing that must not move under that pressure without the operator's hand on it.

**Acceptance criteria:**

1. Given a role whose policy is local-only, When its local route times out or errors and a cloud fallback is available, Then the router does NOT move the payload to the cloud route: the step fails or waits under the existing deadline rules (US-FW-170), and the boundary refusal is logged.
2. Given a role whose operator-set policy permits cloud routes, When a fallback moves its payload from a local to a cloud route, Then the move is logged with the from-route, the to-route, and the triggering reason, and the run's record shows the payload left the network.
3. Given a route configuration naming an endpoint that is not on the operator's endpoint allowlist, When the router loads it, Then the endpoint classifies as cloud and untrusted: local-only roles refuse it, and the misconfiguration is surfaced to the operator.
4. Given a mid-run route switch by the operator, When it takes effect, Then it is recorded as an operator action with before and after routes — route history is auditable per run.
5. Given any crew member, When it attempts to change a route, endpoint, or boundary policy through a tool, Then no crew tool path exists for it; configuration changes arrive only as operator actions (and are sealed under US-FW-187).
6. Given a run that stayed entirely on local routes, When its record is reviewed, Then the record states the data boundary held: no payload left the owner's network during the run.
7. Given per-role model configuration (US-FW-053), When boundary policy and model choice disagree (a local-only role configured with a cloud model), Then the boundary policy wins, the conflict is surfaced at configuration load, and the role does not run until the operator resolves it.

**Definition of Success:** Routes are classified local or cloud from an operator allowlist; fallbacks never move a payload across the boundary unless the role's operator-set policy explicitly permits it; every crossing is logged; and route configuration is operator-only, with policy winning over model choice on conflict.

## Scope guard

This story governs where payloads go, not how long routes may take (US-FW-170), which model a role prefers (US-FW-053/062), or route performance (US-FW-169's bench). A cloud route the operator deliberately chose for a role remains fully supported — the boundary makes the choice explicit, logged, and unchangeable by the crew.

## Tracking

- GitHub: `stories/US-FW-184-model-route-data-boundary.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3081, "US-FW-184 — Model-route data-boundary integrity: fallback never moves data off the owner's network silently" (Captain's Log project 45).
- Captain's Log: card 3081 (project 45) — the same Vikunja record is the board card.
