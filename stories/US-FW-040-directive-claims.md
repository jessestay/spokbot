# US-FW-040 — A directive is claimed once, durably, before it executes

**Story:** As the operator of a Spokbot instance, I want every
directive claimed exactly once — the claim written to the poll
state *before* execution begins — so that the retry-queue drain
and the channel scan can never execute the same directive twice
in one cycle, a second driver can never pick up work already in
flight, and a cycle killed mid-execution leaves a claim the next
cycle can recover from instead of a silent duplicate or a lost
directive.

**Difficulty:** 3 points.

**Acceptance criteria:**

1. Given two claimers for the same `channel:ts`, When both
   attempt to claim it, Then exactly one wins and the second is
   told the claim is held.
2. Given a claim marked completed, When a later claim arrives
   for the same key, Then it is refused as `completed`, so an
   interrupted state commit can never cause a finished directive
   to run again.
3. Given a claim older than the claim TTL (default: the
   directive execution envelope budget), When a new claim
   arrives, Then the claim is reclaimable — the killed-claimer
   crash-recovery path.
4. Given an expired, never-completed claim, When the expiry
   sweep runs, Then the claim is handed back to the retry queue
   via the injected requeue callback with its original
   text/agent/attempt counters, so a crashed directive is
   delayed by at most one envelope budget, never lost — even
   when its message sits below the channel watermark.
5. Given a held claim, When it is released, Then the key is free
   for an immediate re-claim.
6. Given the retry drain pushing directives, When a directive is
   claimed by the drain or carries a live claim from another
   path, Then the drain does not push it a second time, and
   does not push the live-claimed directive at all.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-040.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-040.test-harness.mjs`.

`slack-agents/engine/tests/directive-claims.test.js`
(jest) — pins the claim contract for
`slack-agents/engine/directiveClaims.js` and its wiring in the
shared drains (`engine/directiveFinalize.js`) and the poller
(`engine/directivePoll.js`):

- two claimers for the same `channel:ts`: exactly one wins; the
  second is told the claim is held;
- a completed mark is terminal: later claims are refused as
  `completed`, so an interrupted state commit can never cause a
  finished directive to run again;
- a claim older than the claim TTL (default: the directive
  execution envelope budget) is reclaimable — the killed-claimer
  crash-recovery path;
- the expiry sweep hands an expired, never-completed claim back
  to the retry queue (via the injected requeue callback) with
  its original text/agent/attempt counters, so a crashed
  directive is delayed by at most one envelope budget, never
  lost — even when its message sits below the channel watermark;
- releasing a claim frees the key for an immediate re-claim (the
  normal failure path: finalize's retry/dead-letter machinery
  owns the directive's future, the claim does not);
- the retry drain claims what it pushes: a directive claimed by
  the drain is not pushed a second time, and a directive with a
  live claim from another path is not pushed at all.

**Background:** Phase 4 of the soak fix plan (2026-11-21).
Phase 3 slice 1's battery A re-run executed the directive
**twice** in one cycle: the retry drain pushed it from
`_pendingRetry` and the channel scan pushed it again from the
live channel, because the earlier cycle that had picked it up
was killed before its state commit — nothing on disk said the
directive was spoken for. The two executions were concurrent
and idempotent by luck (same fileWrite), not by design.

The claim record lives in the poll state (`state._claims`),
keyed `channel:ts`, carrying claimer, claim timestamp, and
enough of the directive (agent, msgTs, text, requeue/attempt
counters) for the expiry sweep to rebuild a retry entry. The
poller saves the state immediately after the drain+scan phase —
claims are durable BEFORE the batch executes — and settles each
claim when its item finalizes: completed on success, released
whenever the retry/dead-letter machinery or a rescan owns the
directive's future. The engine-side intake scan keeps its own
intake-record claim system (Phase F stand-down already prevents
the two drivers from working simultaneously); the shared drains
are claim-guarded, so both drivers benefit.

## Tracking

- GitHub: `stories/US-FW-040-directive-claims.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
