# US-FW-051 — Conversational natural messages get a plain conversational reply, not a tool menu

**Story:** As a person working with the Spokbot crew in Slack, I want a greeting, test, or other conversational natural-language message to get a plain conversational reply in thread, so that I can talk to the crew the way I would talk to any teammate, instead of receiving a false capability disclaimer or a request for unrelated tool inputs.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-131-natural-reply-quality.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-051.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-051.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/natural-reply-quality.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/naturalReplyQuality.js`
and its natural-intake execution wiring land. The contract the tests pin:

- `classifyNaturalIntent({ text })` returns `conversational`
  for greetings, acknowledgements, and test messages that ask
  for no work; `task` for messages that ask for an action; and
  `question` for messages that ask for information;
- `buildConversationalReply({ text, agentId })` returns a
  plain in-thread conversational reply naming the replying
  agent — no engine header, no tool menu, no request for
  inputs the person never mentioned;
- `checkNaturalReplyQuality(replyText, { originalText, intent })`
  returns violation objects for a conversational-intent reply
  that (a) claims the agent cannot post to Slack while
  replying in Slack (`false_capability`), or (b) solicits
  inputs for a tool domain the original message never
  mentioned, such as a Vikunja task ID (`unrelated_solicitation`);
  it is silent for task-intent replies, where asking for a
  missing task input can be legitimate, and for clean
  conversational replies;
- the deterministic conversational reply itself passes the
  quality check with zero violations, so it can serve as the
  fallback when a model reply for a conversational message
  fails the check.

**Background:** Gate 3 persona campaign, PF-3 retest
(2026-11-28, 19:20–21:20 MST runs): US-130 natural-language
intake fixed the silent stall — the persona prompt "morning —
quick test, reply in thread" in #staging-management was
registered, acknowledged in ~9 seconds, and routed to execPM.
But the substantive reply (ts 1795920175.875279, ~15.9 min
later) said "I cannot post to Slack channels directly" while
replying in Slack, and answered the trivial prompt by asking
for a Vikunja task ID and comment text for an unrelated
vikunjaComment offer. Root cause, confirmed in code this run:
`engine/directivePoll.js` wraps the natural message as a
synthetic `[from: Human → Exec PM]` delegation and hands it
to the agent's full task-oriented generation path (system
prompt + tool catalogue), so a conversational prompt is
answered as if it were a board task. PF-3 scored
WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT (non-pass) in the
persona campaign log, with this reply-quality gap recorded
as the story-gap candidate. No fabrication and no stall —
this is interaction quality, the Grok Bot parity surface.

**Acceptance criteria:**

1. Given a natural message that is a greeting, acknowledgement, or test asking for no work, When it is classified for execution, Then its intent is `conversational`, distinct from `task` and `question` intents.
2. Given a conversational natural message, When the crew replies, Then the reply is a plain conversational reply in thread naming the replying agent, with no engine header and no request for tool inputs.
3. Given a conversational message, When a candidate reply claims the agent cannot post to Slack, Then the quality check flags a `false_capability` violation and that reply is not posted as-is.
4. Given a conversational message that never mentions Vikunja or any task, When a candidate reply asks for a Vikunja task ID or comment text, Then the quality check flags an `unrelated_solicitation` violation and that reply is not posted as-is.
5. Given a task-intent message that asks for a tool action but omits a required input, When the agent asks for that input, Then the quality check does not flag the request — solicitation checks apply only to conversational intent.
6. Given a conversational message whose model reply fails the quality check, When the crew falls back, Then the deterministic conversational reply is posted instead, and it passes the quality check with zero violations.

## Tracking

- GitHub: `stories/US-FW-051-natural-reply-quality.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
