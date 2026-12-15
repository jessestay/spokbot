# US-FW-037 — Directives get a lane with priority, a bounded number of attempts, and a visible death

**Story:** As the operator of a Spokbot instance, I want CEO
directives to run through a lane that caps simultaneous LLM work
and admits directives ahead of background work, and I want a
directive that cannot complete to stop after a bounded number of
attempts and say so in the channel where it was issued, so that a
failing directive can never again burn the box for a day in
silence the way the soak's v2 did (16+ retries over 28 hours,
zero completions, nobody notified).

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/tests/directive-lane.test.js`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-037.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-037.test-harness.mjs`.
(jest) — pins the lane contract for
`slack-agents/engine/directiveLane.js`: at most cap executions at
once across classes, waiting directives admitted before waiting
board work, FIFO within a class, a rejecting execution releases
its slot and propagates its error.
`slack-agents/engine/tests/directive-dead-letter-cap.test.js`
(jest) — pins the cap in `slack-agents/engine/directiveFinalize.js`:
attempts accumulate through queue/drain cycles and resurrections,
the 4th failure dead-letters the US-117 way (resurrectable, no
notice), the 6th dead-letters FINAL (no requeueAt, never
resurrected), legacy entries keep the old drain semantics, and
the failure notice posts once, threaded, in plain language
(never the raw reason code); finalizeDelegation posts it exactly
when the cap is reached and not before.
`slack-agents/engine/tests/autonomous-duties-suppression.test.js`
(jest) — pins the duty gate in `slack-agents/utils/autonomousDuties.js`:
with MACF_AUTONOMOUS_DUTIES=off, jobcoach and execPM init arm no
crons and their startup duties never fire; unset (host process),
both arm and fire as before.
`slack-agents/engine/tests/anthropic-local-smart-gate.test.js`
(jest) — pins the #807 quality gate in
`slack-agents/utils/anthropic.js` for the macf-local-smart route:
a local-smart text-only answer with tools on offer is no_result,
and a local-smart run with an executed tool call finalizes
stamped as a local route.

**Background:** Phase 1 slice 2 of the soak fix plan
(2026-11-21). The Phase 0 diagnosis measured the contention
amplifier (sec.6): up to 8 route attempts in flight from the
poller against a single-slot Ollama on 4 cores, multiplying every
latency until legs died at their budgets. And the soak report's
headline failure was not only that directives died but that they
died silently and without bound: the retry machinery gave each
directive 3 retries per cycle and up to 8 auto-requeue
resurrections with a fresh budget each — 16+ executions for v2 —
with the death recorded only in a state file and an internal gap
log. Slice 1 (US-FW-036) fixed context and budgets; this slice
bounds the concurrency and the attempts, and makes the death
visible where the directive was issued. The same slice closes
the adjacent gap slice 1 flagged: the #807 gate's own route set
in utils/anthropic.js also omitted macf-local-smart, so the
primary local leg's text-only answers escaped the gate that
exists to reject exactly those.

**Acceptance criteria:**
- Given board work and directives waiting in the poller process,
  When an execution slot frees, Then a waiting directive is
  admitted before any waiting board work, and no more than the
  lane cap of executions ever runs at once.
- Given a directive that keeps failing, When its third failed
  execution is recorded, Then it is dead-lettered permanently
  (never auto-requeued) and a plain-language failure notice
  naming the directive is posted in its originating channel,
  threaded on the directive.
- Given a final answer from the macf-local-smart route with
  tools on offer, When the answer contains no executed tool
  work, Then the run is no_result under the #807 gate, exactly
  as for macf-local and macf-cheap.

**Implementation (2026-11-21):** `slack-agents/engine/directiveLane.js`
is a new priority-aware concurrency limiter (cap = the poller's
DELEGATION_CONCURRENCY); `slack-agents/engine/directivePoll.js`
routes batch delegations through it as 'directive' work and
roadblock routing as 'board' work. The lane's priority guarantee
also required suppressing a bypass the battery exposed live:
every agent's init() arms autonomous duties (crons plus startup
timers — jobcoach's startup search 60s after init, execPM's
startup health check after 30s), and the poller initializes all
agents for relay wiring, so those duties fired mid-cycle and
queued on the single-slot local model ahead of the directive
(battery A's first leg timed out at 600s behind the jobcoach
scan). `slack-agents/utils/autonomousDuties.js` gates arming on
MACF_AUTONOMOUS_DUTIES != 'off'; all ten duty-arming agents check
it in init, and directivePoll sets it 'off' for its cycle process
— host processes (index.js, runStandalone) never set it, so
duties run there unchanged. In
`slack-agents/engine/directiveFinalize.js`, a lifetime attempt
count (MAX_DIRECTIVE_ATTEMPTS = 6) is carried through the retry
queue and every resurrection, composing with the US-117 per-cycle
machinery (which is unchanged: a cycle is the initial attempt + 3
queued retries, then a resurrectable dead-letter); at 6 lifetime
failures the dead-letter is stamped `final: true` with no
requeueAt, the drain never resurrects final entries (legacy
entries keep AUTO-REQUEUE), and finalizeDelegation posts
postDeadLetterNotice — plain language, threaded, best-effort —
in the same cycle the cap is reached (a non-final death posts no
notice). Six = one full US-117 cycle plus two further failed
executions in the resurrected second life: a transient-cause
death is cured by the resurrection itself, so two more failures
prove the cause structural. `slack-agents/utils/anthropic.js`'s gate set
now includes macf-local-smart, kept in sync with
utils/litellm.js. Deployed to the staging (soak) tree and proven
by a live three-directive battery in #staging-management — see
the slice report,
your_files/spokbot-phase1-slice2-report-2026-11-21.md.

## Tracking

- GitHub: `stories/US-FW-037-directive-lane-and-dead-letter-cap.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
