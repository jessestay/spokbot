# US-FW-178 — Slack intake verifies who is speaking: only the owner can originate a directive

**Story:** As a Spokbot owner, I want the crew's Slack intake to verify the posting user's identity before any message gains directive authority — my messages task the crew, anyone else's messages are conversation at most — so that a workspace member, a guest, or a spoofed delegation header cannot hand my crew orders it will obey.

**Difficulty:** 8 points. Sizing rationale: intake is the crew's front door and feeds every downstream system (delegation, tools, publishing); the fix has to distinguish owner, crew, other humans, and bot/app posts across channel messages, DMs, and threaded replies without breaking the persona campaign's simulated-human exercises or the crew's own sub-delegation traffic.

**Tests:** `slack-agents/engine/features/us-233-slack-intake-identity.feature` (BDD) and `slack-agents/engine/tests/slack-intake-identity.test.js` (jest, SI-a..SI-h) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned identity check lands in the intake path. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-178.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-178.test-harness.mjs`.

- `classifyIntakeIdentity({ user, botId, subtype, username }, instanceConfig)` returns `owner`, `crew`, `other_human`, or `bot` from the message's verified Slack user identity and the instance's configured owner user ID — never from anything inside the message text.
- A delegation header (`[from: X → Y]`) confers the authority of the VERIFIED poster, not of the name written in the header: a `[from: CEO → …]` header posted by a non-owner user is treated as that user's own message and the mismatch is logged loudly.
- Only `owner` messages are claimed as directives with tool authority. `other_human` messages may receive a conversational reply through a no-tools path, per channel configuration, and are never wrapped as `[from: Human → …]` directives.
- The owner identity and any additional allowlist live in instance configuration, set by the operator; no message content, file, or crew action can add an identity to it.

**Background:** Read from the live framework tree, Dec 22, 2026. `engine/directivePoll.js` scans team channels for delegation headers and, for plain messages, routes natural-language intake: any top-level message that is not bot-authored is classified by `utils/naturalLanguageIntake.js`'s `classifyNaturalMessage`, which checks only whether the text parses as a delegation header — it never compares the posting user against the owner. The poller then wraps the text as `[from: Human → <Role>]` and claims it as a directive (directivePoll.js, natural intake path). Crew authorship, by contrast, IS proven for crew sub-result posts (recorded ts registry and Slack username match, US-FW-081) — the system verifies its own agents more carefully than its owner. Consequences, concretely: any Slack user with access to a crew channel — a contractor, a guest, a future community member — can task roles that hold desktop-commander and publishing tools; and because the delegation header is parsed from message TEXT, a non-owner can type `[from: CEO → CTO]` and have it read as the owner's top-priority directive class (the poller's priority lane 0 is literally "Jesse's direct directive (from: CEO)"). US-FW-176's guardrail refuses tool calls whose authority traces to a non-owner message, but intake is where the false authority is minted; this story stops it at the door.

**Acceptance criteria:**

1. Given a channel message posted by the instance's configured owner user ID, When intake classifies it, Then it is claimed as a directive with the owner's authority, exactly as today.
2. Given a channel message posted by any other human user, When intake classifies it, Then it is NOT claimed as a directive: it receives at most a conversational, no-tools reply per channel configuration, and the message is never wrapped as a `[from: Human → …]` directive.
3. Given a message whose text carries a `[from: CEO → CTO]` delegation header but whose verified posting user is not the owner, When intake processes it, Then the header confers no CEO authority, the message is treated as its actual poster's, and a header-spoof event is logged loudly on the operator surface.
4. Given a crew-authored sub-delegation between two agents, When intake processes it, Then crew authorship is verified by the existing US-FW-081 proofs (recorded ts or crew username match) and the delegation proceeds — the identity check does not break inter-agent traffic.
5. Given a bot- or app-authored post (including incoming-webhook posts), When intake classifies it, Then it is never claimed as a human directive of any authority class.
6. Given a DM conversation with the crew, When the sender is not the owner, Then the same rule applies as in channels: conversation at most, no directive authority, no tool-bearing role engaged.
7. Given the instance configuration, When the owner identity is read, Then it comes from operator-set instance configuration (a Slack user ID), and no crew tool, message, or file content can modify the configured owner identity or allowlist.
8. Given a message whose poster identity cannot be determined (missing user fields), When intake classifies it, Then it fails closed: treated as `other_human` at best, never as owner, and the uncertainty is logged.

**Definition of Success:** Directive authority in Slack intake is minted only from a verified Slack user identity matching the operator-configured owner; delegation headers assert nothing the poster's identity does not prove; non-owner humans get conversation, never commands; and spoofed-header and unknown-identity cases fail closed and are logged.

## Scope guard

This story governs intake only — who may originate work. What an authorized directive may then do is bounded by US-FW-176 (guardrail), US-FW-179 (attenuation), and US-FW-180 (high-impact confinement). The persona campaign's simulated-human posts keep working through the campaign's own configured identity, recorded as campaign traffic, not owner traffic.

## Tracking

- GitHub: `stories/US-FW-178-slack-intake-identity.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3075, "US-FW-178 — Slack intake identity: only the owner can originate directives" (Captain's Log project 45).
- Captain's Log: card 3075 (project 45) — the same Vikunja record is the board card.
