# US-FW-083 — Local model calls are serialized through one gate so a single-slot local engine is never queued into timeouts

**Story:** As a Spokbot user waiting on a multi-agent job, I want local model calls to pass through a single concurrency gate sized to the local engine, so that concurrent sub-agents queue fairly in-process instead of overwhelming a one-slot Ollama runner and failing as empty responses and 300-second timeouts.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given the local gate's default limit, When two local model calls are started at once, Then only one runs at a time and the second starts only after the first releases the gate.
2. Given a caller waiting longer than the gate's queue timeout, When the timeout elapses, Then the caller fails with a clear gate-timeout error instead of waiting unboundedly behind the queue.
3. Given a call that throws while holding the gate, When it finishes, Then the gate is released and the next queued caller proceeds.
4. Given a non-local (cloud) model call, When it is started, Then it does not consume a local gate slot.
5. Given the gateway chain contains two model names served by the same local engine, When the gate is consulted, Then both names count against the same single local slot (model alternation does not create parallel capacity).
6. Given a gate with queued callers, When a slot frees, Then callers are admitted in arrival (FIFO) order.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-083.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-083.test-harness.mjs`.

`slack-agents/engine/features/us-163-local-model-concurrency-gate.feature` (BDD) and `slack-agents/engine/tests/local-model-concurrency-gate.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/localModelGate.js` lands. The contract the tests pin:

- `createLocalModelGate({ limit, queueTimeoutMs })` — returns `{ run(fn, opts), stats() }`; `run` executes `fn` holding a slot, FIFO admission, queue-timeout error `local_gate_timeout`, release on throw.
- `isLocalModel(modelName)` — true for the local legs (`macf-local-smart`, `macf-local`, `macf-cheap`, `ollama_chat/*`); false for cloud names.
- Default limit is 1 (a single-slot local engine); the limit is configurable per install for engines that genuinely serve parallel slots.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 7 (2026-12-06, scored FAILS on execution): the directive dead-lettered FINAL as `no_result` after 6 attempts with "4 empty response(s), no transport errors" and relentless session rotations. The 2026-12-06 17:20 driver diagnosis verified at the source on spokbot-server: the staging Ollama runner is a single llama-server process started with `-np 1` (one parallel slot) at 16384 context; the gateway chain alternates two different 3B models (qwen2.5 via macf-local-smart, llama3.2 via macf-local) into that one slot, forcing model swaps; the poller runs up to 4 delegations concurrently (DELEGATION_CONCURRENCY cap 4 in directivePoll.js), each making multi-step model calls with rotations and retries, so calls queue behind one slot, hit the 300s local-attempt cap (35 timeout lines in the poller log), trip the empty-streak circuit breaker (30 trips recorded), and surface upstream as empty responses. A controlled small "PONG" probe sent directly to Ollama during this state never returned within its 180s timeout, while the same models pass standalone benches when the engine is idle — the defect is concurrency into a single-slot engine, not payload size alone and not a gateway outage. Server load average 6.8 with 4.3 GB swap in use compounds the queueing.

## Tracking

- GitHub: `stories/US-FW-083-local-model-concurrency-gate.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
