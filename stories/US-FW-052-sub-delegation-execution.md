# US-FW-052 — An explicitly ordered sub-delegation actually executes before the reply is written

**Story:** As a person directing the Spokbot crew in Slack, I want a directive that explicitly orders one Bot to delegate a sub-check to another Bot to actually run that sub-delegation and fold the real result into the reply, so that bot-to-bot handoffs happen the way a Grok Bot team takes and relays orders, instead of the first Bot quietly doing the work itself and crediting the other Bot.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-132-sub-delegation-execution.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-052.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-052.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/sub-delegation-execution.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/subDelegation.js`
and its wiring into the agents' delegation handling land.
The contract the tests pin:

- `extractExplicitDelegation(requestText)` returns
  `{ targetAgentId, targetName, task }` when a directive
  request explicitly orders a sub-delegation ("Delegate a
  sub-check to the Researcher: ask them to confirm …",
  "Ask the Researcher to …", "Have the CTO check …"), with
  the target resolved through the same DELEGATION_TARGETS
  table the router uses; it returns null for a mere mention
  of another Bot, for the receiving Bot itself, and for a
  request that orders no delegation;
- `buildSubDelegationMessage({ fromAgentId, targetName, task })`
  returns a delegation message in the exact
  `[from: <sender> → <target>] <task>` shape the receiving
  agent's shared header parser accepts;
- `runExplicitDelegation({ requestText, fromAgentId, relayFn })`
  executes the extracted delegation through the injected
  relay BEFORE the reply is finalized and returns
  `{ delegated: true, targetAgentId, subResults }`; when no
  explicit delegation is ordered it returns
  `{ delegated: false }` and never calls the relay; when the
  relay returns no completed sub-result it returns
  `{ delegated: true, targetAgentId, subResults: [] }` so the
  caller can report the handoff honestly instead of
  crediting the other Bot (the reply-grounding delegation
  pass remains the backstop).

**Background:** Gate 2 mini-soak directive #7 and its
remedial re-check (2026-11-28, driver log 09:20 + 13:20
runs), rescored as persona campaign row #23 FAILS
(2026-11-29 07:20 run). The #7 directive reads verbatim:
"Delegate a sub-check to the Researcher: ask them to confirm
the title of https://spokbot.org. Fold their answer into your
reply here, naming who provided it." In both soak attempts
and the remedial re-check, no cro sub-execution ever
occurred. Root cause, confirmed in code this run: the only
delegation mechanism is `utils/delegation.js relay()`, which
scans the agent's GENERATED reply text for
`[from: X → Y]` headers — and every agent calls it only
after generating its reply (e.g. agents/cto.js:
generateWithTools → relay(response)). Nothing translates a
directive's own explicit delegation instruction into a relay
call before generation. In #7 the CTO's model simply ran
webFetch itself, never emitted a delegation header, and
credited the Researcher in prose (run 1 + re-run: grounding
failure; remedial: the Nov 28 grounding fix caught the claim
and the factual fallback posted — replies are now SAFE, but
the handoff itself still does not happen). Row #23 is a
claimed 'have' row ("Bot-to-bot async DMs and handoffs"), so
this is a regression finding under the campaign plan §4, and
the Grok Bot parity surface: a Grok Bot team member told to
ask a teammate does ask the teammate.

**Acceptance criteria:**

1. Given a directive request that explicitly orders a sub-delegation to a named Bot, When it is extracted before generation, Then the target Bot and the sub-task are identified, with the target resolved through the same delegation-targets table the router uses.
2. Given an extracted explicit delegation, When the sub-delegation message is built, Then it is in the exact header shape the receiving Bot's shared delegation-header parser accepts, so the receiving Bot does not reject it as an unknown or malformed target.
3. Given an explicit delegation order, When the receiving Bot handles the directive, Then the sub-delegation executes through the relay before the reply is finalized, and the completed sub-result is available to fold into the reply.
4. Given a directive request that merely mentions another Bot without ordering a delegation, When it is extracted, Then no delegation is extracted and no relay call is made.
5. Given an explicit delegation order whose relay returns no completed sub-result, When the handler reports the outcome, Then the delegation is reported as attempted-but-uncompleted, never as a completed result the reply may credit to the other Bot.
6. Given a directive request addressed to the same Bot it would delegate to, When it is extracted, Then no self-delegation is extracted.

## Tracking

- GitHub: `stories/US-FW-052-sub-delegation-execution.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
