# US-FW-075 — A recovered natural-language directive keeps its delegation header

**Story:** As a Spokbot user, I want a natural-language task that is recovered after a crash to be retried in the same executable form it first ran in, so that a crew Bot can actually do the work on retry instead of failing instantly on every attempt.

**Difficulty:** 3 points.

**Tests:** `slack-agents/engine/features/us-155-natural-recovery-header.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-075.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-075.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/natural-recovery-header.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands. The contract the tests pin:

- `ensureDelegationHeader(text, agentId)` in
  `utils/delegationHeader.js`: a plain natural-language text with a
  known target agent is wrapped in the synthetic header the natural
  intake execution path uses (`[from: Human → <agent>] <text>`), so
  the target agent's own `parseDelegationForAgent` accepts it with
  the original request verbatim; a text that already carries a
  delegation header (for this agent or any other) is returned
  unchanged; an unknown agent or empty text is returned unchanged;
  wrapping is idempotent.
- The claim-sweep recovery path (`sweepExpiredClaims` in
  `engine/directiveClaims.js`) requeues a swept claim's text through
  that guarantee, so a directive recovered after its executing
  process died reaches the retry queue in a form its agent can
  parse — regardless of which text shape was stored in the claim.
- The natural-intake claim in `engine/directivePoll.js` stores the
  same wrapped execution text it hands to the agent (one text, two
  uses), so the claim, the execution, and any later recovery can
  never diverge again. (Pinned by the sweep-level tests plus the
  live re-run of R-CEO-2; the poller's claim call is a one-line
  alignment to the execution item it already builds.)

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
scored FAILS 2026-12-03 (11:20 run): the natural-language task
"Take the launch one-pager from idea to reviewed draft by Friday."
was claimed by Exec PM and its first execution genuinely started
(the poller log shows the delegation executing and tool discovery
beginning), but the staging unit was OOM-killed ~6 minutes later,
mid-execution. The claim sweep recovered the directive into the
retry queue — with the claim's stored text, which for natural
intake is the ORIGINAL PLAIN MESSAGE, while the execution item the
poller builds carries the synthetic header
`[from: Human → Exec PM] …`. Every agent's `handleDelegation`
accepts only a parseable delegation header (the shared
`parseDelegationForAgent`, US-FW-052 era), so each recovered
attempt returned false in 0.0 seconds with no model call and no
tool executions, burned all 6 lifetime attempts on a deterministic
failure, and dead-lettered FINAL (park ticket 1489). The
dead-letter record itself proves the shape: its stored text is
the plain prompt plus retry strategy notes, with no header
anywhere. This is the same defect class as the Nov 28 alias fix
(router/agent text-shape drift), one layer down: the claim store
and the execution path held two different texts for one
directive. Header directives are unaffected — their claim text
already is the full headered message. The fix belongs at the
shared recovery point, not in any one agent: agents must never be
asked to parse a bare natural message as a delegation.

**Acceptance criteria:**

1. Given a plain natural-language task text and a known target agent, When `ensureDelegationHeader` runs, Then the result is accepted by that agent's `parseDelegationForAgent` with the original task as the request, verbatim.
2. Given a text that already carries a delegation header for the same agent, When `ensureDelegationHeader` runs, Then the text is returned unchanged.
3. Given a text that already carries a delegation header for a different agent, When `ensureDelegationHeader` runs for another agent, Then the text is returned unchanged — another Bot's directive is never rewritten.
4. Given an unknown agent id or an empty text, When `ensureDelegationHeader` runs, Then the text is returned unchanged and nothing is invented.
5. Given a wrapped natural text, When `ensureDelegationHeader` runs a second time, Then the result is identical — wrapping is idempotent.
6. Given an expired claim whose stored text is a plain natural-language task for a known agent, When the claim sweep recovers it into the retry queue, Then the requeued text is accepted by that agent's delegation parser with the original task as the request.
7. Given an expired claim whose stored text already carries its delegation header, When the claim sweep recovers it, Then the requeued text is byte-identical to the stored text.
8. Given the R-CEO-2 shape end to end (natural task, claim stored in plain form, executing process dies, claim swept, retry drained), When the drained retry reaches the target agent's delegation parser, Then it is accepted — the instant 0.0-second no_result shape cannot recur from a text-shape mismatch.

## Tracking

- GitHub: `stories/US-FW-075-natural-directive-recovery-keeps-header.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
