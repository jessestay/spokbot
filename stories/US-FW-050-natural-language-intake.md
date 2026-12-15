# US-FW-050 — Natural-language messages are acknowledged and routed without engine headers

**Story:** As a person working with the Spokbot crew in Slack, I want my plain natural-language messages in a crew channel to be acknowledged and routed to an agent without using internal engine header syntax, so that I can talk to the crew the way I would talk to Grok Bot or any teammate, instead of my message stalling silently because it was not formatted as an internal directive.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-130-natural-language-intake.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-050.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-050.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/natural-language-intake.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/naturalLanguageIntake.js`
and its scanner integration land. The contract the tests pin:

- `classifyNaturalMessage({ text, user, botUserId })` returns
  `header` for a message that already carries a parseable
  `[from: X → Y]` delegation header (the existing directive
  path owns it — never double-registered), `bot` for the
  crew bot's own messages, `empty` for blank text, and
  `natural` for any other human message;
- `routeNaturalMessage({ channel, channelDefaults })`
  resolves the channel's configured default agent, falling
  back to `execPM` (the operations/triage role) when the
  channel has no configured default;
- `buildNaturalIntakeRecord({ channel, ts, text, agentId })`
  builds the durable intake record (kind `natural`) the
  scanner registers, carrying the original text verbatim;
- `buildAckText({ agentId })` returns the threaded
  acknowledgement text naming the agent who picked the
  message up — an acknowledgement is posted for every
  natural message, including ones that turn out not to be
  work, so no human message ever stalls silently;
- fail-closed trace: when no agent can be resolved for a
  natural message, the outcome is a durable dead-letter
  trace with reason `natural_unroutable`, never a silent
  skip (the Gate 1 Fix 2 rule applied to natural intake).

**Background:** Gate 3 persona campaign finding PF-3
(2026-11-28, 15:20 MST run): the persona prompt "morning —
quick test, reply in thread" in #staging-management received
no reply and no acknowledgement after 12.1 minutes; poller
cycles completed with "processed 0 directive(s)". Root
cause, confirmed in code this run: `engine/directiveScan.js`
advances the watermark past every message that is neither a
`[ROADBLOCK: …]` nor a parseable `[from: …]` header — a
plain human message is skipped silently, by construction.
Caveat (campaign plan X-8): this describes the staging
Phase F fallback-poller intake, not production's Hatchet
intake. The Grok Bot parity implication is direct: a user
speaking naturally is ignored; the team only takes orders
in its internal header syntax.

**Acceptance criteria:**

1. Given a human posts a plain natural-language message with no engine header in a crew channel the scanner watches, When the scanner runs its next cycle, Then the message is registered as durable intake work (kind `natural`) routed to the channel's default agent, and the watermark advancing past it is backed by that registration.
2. Given a natural message is registered, When the agent picks it up, Then a threaded acknowledgement naming the picking-up agent is posted in reply to the original message — including when the message turns out to be a greeting or a test rather than a task.
3. Given a message that already carries a parseable `[from: X → Y]` header, When the scanner runs, Then the existing directive path owns it and natural intake does not register it a second time.
4. Given a message authored by the crew bot itself, or an empty message, When the scanner runs, Then natural intake ignores it — the crew never acknowledges or routes its own output.
5. Given a crew channel with no configured default agent, When a natural message arrives there, Then it routes to execPM for triage instead of being dropped.
6. Given a natural message for which no agent can be resolved at all, When the scanner runs, Then a durable dead-letter trace with reason `natural_unroutable` is recorded for human review and the message is never silently skipped.

## Tracking

- GitHub: `stories/US-FW-050-natural-language-intake.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
