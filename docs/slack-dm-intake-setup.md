# Slack DM Intake Setup

How to make direct messages work: a human DMs the team agent in Slack,
and the engine picks the message up and routes it to the addressed agent.

This needs more than the basic bot install in [SETUP.md](../SETUP.md) §3.
Two separate Slack apps are involved, and one easily missed setting on
the bot app silently breaks DM intake while everything else looks
healthy. This document covers all of it.

---

## 1. The two apps

DM intake uses **two** Slack apps in the same workspace:

| App | Role |
|---|---|
| **Reader app** (user token, `xoxp-…`) | The engine acts as the workspace owner through this app's *user* token: it opens DM channels and posts into them as the owner. Configure its token as the engine's Slack user token (e.g. `SLACK_MCP_XOXP_TOKEN` in the Slack MCP server config / `hands/grants.json`). |
| **Bot app** (bot token, `xoxb-…`) | The team agent itself — the bot users talk to. This is the app from the basic install (SETUP.md §3). It *receives* the DMs. |

Staging and production deployments may share one workspace and the same
pair of apps; the configuration below applies to the apps, not to a
specific deployment.

---

## 2. Reader app: user token scopes

In the reader app: **OAuth & Permissions → User Token Scopes**.

Read scopes:

- `channels:history`, `channels:read`
- `groups:history`, `groups:read`
- `im:history`, `im:read`
- `mpim:history`, `mpim:read`
- `search:read`
- `usergroups:read`
- `users:read`

Write scopes — **all three are required**, and are the ones most often
missing:

- `im:write` — open direct-message channels
- `chat:write` — post messages as the user
- `mpim:write` — open group DM channels

**After adding scopes, reinstall the app to the workspace**
(OAuth & Permissions → Reinstall / re-authorize). New scopes do not take
effect on an already-issued token until the app is reinstalled.

Symptom when the write scopes are missing: `conversations.open` fails
with `missing_scope`.

---

## 3. Bot app: the Messages tab setting (do not skip)

In the **bot app**: **App Home → Messages Tab** — turn ON:

> **Allow users to send Slash commands and messages from the messages tab**

This setting is off by default, and while it is off, the bot's DM
channel is **read-only for humans everywhere**:

- In the Slack client, the message composer is disabled and the thread
  shows *"Sending messages to this app has been turned off."*
- Via the API, `chat.postMessage` with a user token into the bot's DM
  channel fails with:

  ```
  restricted_action_read_only_channel
  ```

This happens **even with perfect scopes** on the reader app. Scopes,
channel discovery, and engine state can all look completely healthy
while no human message can ever land in the channel. If DM intake
appears configured but no DM ever arrives, check this setting first.

---

## 4. How intake works once enabled

1. The engine (or a test acting as the owner) calls `conversations.open`
   with the bot's user ID using the reader app's user token, which
   returns the DM channel for that bot.
2. A human posts in that channel **from the Slack client**. (Posting via
   `chat.postMessage` with the user token does *not* work for intake:
   Slack stamps token-posted messages with a `bot_id`, and intake skips
   any message carrying one — see §5.)
3. The engine's DM discovery (`slack-agents/utils/dmIntake.js`,
   `discoverDMChannels`) lists DM and group-DM channels
   (`conversations.list` with types `im,mpim`) and merges them into the
   poller's scan set, so the bot's DM channel is watched like any other
   conversation.
4. Per message, intake ignores bot-authored messages and routes
   human-authored DMs to the addressed agent (the default route is the
   lead/CEO agent).

---

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `conversations.open` returns `missing_scope` | Reader app is missing a write scope, or scopes were added but the app was not reinstalled | Add `im:write`, `chat:write`, `mpim:write` (§2), then reinstall the app to the workspace |
| `chat.postMessage` returns `restricted_action_read_only_channel` | Bot app's Messages tab setting is off | Turn ON "Allow users to send Slash commands and messages from the messages tab" in the bot app (§3) |
| Slack client shows "Sending messages to this app has been turned off" and the composer is disabled | Same setting, seen from the client side | Same fix (§3) |
| DM channel is discovered and scanned, but nothing ever intakes | The channel's messages are all bot-authored (e.g. the bot's own standup pings) — intake ignores bot messages by design | Post a message as a human user and confirm the newest message's author is the human, not the bot |
| DM is visible in the channel and the watcher advances past it, but nothing intakes | The message carries a `bot_id` because it was posted through an app token (e.g. `chat.postMessage` with the reader app's user token). Slack stamps **every** token-posted message with a `bot_id` — even one authored by the human owner — and the intake guard skips any message carrying a `bot_id`, treating it as crew output. The guard keys on the presence of `bot_id`, not on which bot posted it | Send the DM from the Slack client instead. Client-composed messages carry no `bot_id` and intake normally |
| Scopes look right in the app config but calls still fail | The running token predates the scope change | Reinstall the app, then copy the fresh user token into the engine's config and restart the component that uses it |

---

## 6. Verification checklist

After setup, confirm each of these before calling DM intake done:

- [ ] `auth.test` with the reader app's user token succeeds, and the
      token's granted scopes (response header `x-oauth-scopes`) include
      `im:write`, `chat:write`, and `mpim:write`.
- [ ] `conversations.open` with the bot's user ID returns a DM channel.
- [ ] A test DM **composed in the Slack client** — not posted via the
      API or any token — reads back in `conversations.history` with the
      **human user** as its author and **no `bot_id`** on the message
      record. (A token-posted DM is stamped with a `bot_id` and intake
      will skip it; see §5.)
- [ ] The engine's poll state shows the DM channel being scanned — its
      watermark for that channel advances past the test message.
- [ ] A human can also type into the bot's DM in the Slack client (no
      "turned off" banner, composer enabled).
