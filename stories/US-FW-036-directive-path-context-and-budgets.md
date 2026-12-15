# US-FW-036 — A directive's prompt fits its model's context, and its timeouts agree with each other

**Story:** As the operator of a Spokbot instance, I want a CEO
directive sent to a local model to arrive whole — system prompt,
full tool schema, and directive text inside the model's context —
and I want every timeout that bounds the work (leg budgets,
rotation, execution envelopes) derived from measured latency and
mutually consistent, so that a directive can complete with tool
work instead of dead-lettering the way all three soak directives
did on Nov 19-20, 2026.

**Difficulty:** 5 points.

**Tests:** `tests/localContextConfig.test.mjs` and
`tests/localContextLive.test.mjs` (framework node:test suite) —
the config half pins num_ctx >= 16384 on every Ollama-backed
gateway deployment and OLLAMA_CONTEXT_LENGTH >= 16384 on the
compose Ollama service; the live half (env-gated on
MACF_OLLAMA_BASE_URL) sends the real directive payload
(`tests/fixtures/directive-payload.json`, generated from this
tree's CTO system prompt + native tool defs) with tools attached
and asserts the backend evaluates >= 98% of the tokens sent at
the configured num_ctx.
`slack-agents/engine/tests/litellm-local-route.test.js` (jest) —
pins the isLocalRoute classification: macf-local, macf-local-smart
and macf-cheap are local; the cloud chains are not.
`slack-agents/engine/tests/budget-invariant.test.js` (jest) —
for every shipped model profile, asserts every execution envelope
(poller inline, poller workflow cap, work-engine envelope)
strictly exceeds the profile's worst-case rotation total and
that no single leg budget exceeds an envelope.

**Background:** Phase 1 slice 1 of the soak fix plan
(2026-11-21). The Phase 0 diagnosis measured two independent
directive-killers: (1) the engine's directive payload is
~4,350-4,500 tokens while every Ollama runner in the soak ran
the default 4,096-token context, and with tools attached only
2,050 tokens were evaluated — the tool definitions never reached
the model, so no directive ever executed a tool; (2) the timeout
budgets were mutually incoherent — a 600s work envelope shorter
than a single 1,500s leg, a 300s workflow cap that killed a
directive mid-generation, a 6,000s rotation worst case above
every envelope. A third, latent defect: utils/litellm.js did not
classify macf-local-smart as a local route, so the primary local
leg was budgeted as a cloud call.

**Acceptance criteria:**
- Given a directive-shaped request (system prompt ~2,800 tok +
  tools schema ~1,500 tok + user text) served by a local leg,
  When the request reaches the model, Then the backend evaluates
  >= 98% of the tokens sent, with tools attached.
- Given any shipped model profile, When its leg budgets and
  rotation are computed, Then every execution envelope strictly
  exceeds the worst-case rotation total and no leg budget
  exceeds an envelope.
- Given the route macf-local-smart, When the gateway client
  selects an attempt timeout, Then it uses the local budget,
  not the cloud budget.

**Implementation (2026-11-21):** gateway/litellm_config.yaml
gains num_ctx: 16384 on both Ollama deployments (KV-cache cost
documented in the file); docker-compose.yml's Ollama service
gains OLLAMA_CONTEXT_LENGTH=16384; the local-first example
profile's local_timeout_ms is derived from the diagnosis's
measured rates (600,000ms) and its empty_response_retries drops
to 1 so its rotation worst case (2,640,000ms) fits the envelopes;
all three envelope defaults (directivePoll inline + workflow,
workEngine execution) are 3,600,000ms; utils/litellm.js exports
an isLocalRoute that includes macf-local-smart. Verified live
against the staging Ollama (0.40.8) — see the slice report,
your_files/spokbot-phase1-slice1-report-2026-11-21.md. The
staging gateway config on the server is a deployment artifact,
not a framework file: it gains the same num_ctx at deploy time,
which is a later slice's step, as is the persona-campaign gate.

Also linked (linkage lint, US-FW-007): `slack-agents/engine/tests/litellm-local-timeout-budget.test.js`.

## Tracking

- GitHub: `stories/US-FW-036-directive-path-context-and-budgets.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
