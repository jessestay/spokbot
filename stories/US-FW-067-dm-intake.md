# US-FW-067 — A user can reach the crew by direct message

**Story:** As a person working with the Spokbot crew in Slack, I want to send a Bot a direct message and have it acknowledged and routed the same way a channel message is, so that I can work with the crew where I already chat instead of only in the channels the operator listed.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-147-dm-intake.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-067.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-067.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/dm-intake.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/dmIntake.js`
lands. The contract the tests pin:

- `isDMChannelId(channelId)` returns true only for a
  Slack DM channel id (the `D` prefix); channel (`C`) and
  group (`G`) ids and non-strings are not DM channels.
  This matches the semantics `utils/dm.js` already uses
  for DM events.
- `discoverDMChannels(client)` asks Slack which DM
  conversations exist (`conversations.list` with the
  `im,mpim` types) and returns `{ channels, error }`:
  the DM channel ids found, with `error` null on success.
  On a Slack failure it returns an empty channel list and
  the error message — discovery failing never throws into
  the poller and never invents a DM channel.
- `mergeScanChannels(channelIds, dmChannelIds)` returns
  the scan list the intake paths walk: the configured
  channels first, in their given order, then the DM
  channels, de-duplicated, with anything that is not a
  channel or DM id dropped — the channel coverage the
  Gate 1 fixes established cannot regress by adding DMs.
- `routeDMMessage({ channel, text, botUserId, userId })`
  classifies one message from a DM channel: a message the
  Bot itself authored is `{ kind: 'ignore', reason:
  'bot_authored' }` (the crew never intakes its own DM
  output); a `[from: X → Y]` header directive is
  `{ kind: 'directive', agentId }` with the target
  resolved through the same DELEGATION_TARGETS table the
  channel paths use; a header naming no roster agent is
  `{ kind: 'unknown_target', target }` so it can be
  dead-lettered with a trace instead of vanishing; any
  other message is `{ kind: 'natural', agentId:
  'execPM' }` — a DM has no channel default, so natural
  DM work goes to execPM triage, the same fallback
  unlisted channels get. A message that is not from a DM
  channel classifies as `null`.

**Background:** Persona campaign row #14 (Slack surface:
Bots in channels/DMs), scored
WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-11-29.
Channels are proven live repeatedly — the Gate 2 soak
re-run and PF-3 all ran as threaded work in staging
channels — but the staging intake paths
(`engine/directiveScan.js`, `engine/directivePoll.js`)
scan only the listed channel IDs; no DM channel is ever
scanned, so a user DMing a Bot gets no intake at all in
this tree (grep + channel-list verified 2026-11-30).
`utils/dm.js` already gives agents DM *sending* helpers
and classifies DM events for the event-driven path, but
nothing discovers DM conversations for the polling
intake paths or routes a polled DM message. This story
is only that intake layer: discovery, scan-list merge,
and per-message routing classification. Wiring the
discovery into both intake paths (so the two paths
cannot drift, per the Gate 1 Fix 1 rule) and the live
staging exercise follow in the same fix loop.

**Acceptance criteria:**

1. Given a Slack channel id, a group id, a DM id, and a non-string, When DM classification is made, Then only the DM id is classified as a DM channel.
2. Given a Slack client whose conversation list includes DM and group-DM conversations alongside ordinary channels, When DM discovery runs, Then it returns exactly the DM conversation ids and no error.
3. Given a Slack client whose conversation list call fails, When DM discovery runs, Then it returns an empty channel list and the failure as an error value, and it does not throw.
4. Given the configured channel list and a discovered DM list that repeats a channel and includes an invalid id, When the scan list is merged, Then the result keeps the configured channels first in order, appends each DM channel once, and contains no duplicate or invalid entry.
5. Given a DM message authored by the Bot itself, When the message is routed, Then it is classified as ignored with the reason `bot_authored`.
6. Given a DM message carrying a `[from: CEO → Lawyer]` header, When the message is routed, Then it is classified as a directive for the `lawyer` agent id, resolved through the same delegation table the channel paths use.
7. Given a DM message carrying a header that names no agent in the roster, When the message is routed, Then it is classified as `unknown_target` carrying the named target, so the intake path can leave a durable dead-letter trace.
8. Given a plain-language DM message with no header, When the message is routed, Then it is classified as natural work for execPM triage.
9. Given a message from an ordinary channel, When DM routing is asked to classify it, Then it returns null — DM routing never claims channel traffic.

Also linked (linkage lint, US-FW-007): `slack-agents/engine/tests/dm-intake-wiring.test.js`.

## Tracking

- GitHub: `stories/US-FW-067-dm-intake.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
