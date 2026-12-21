# US-FW-171 — A crew member can hand a live voice call to another crew member mid-conversation, with the context carried across

**Story:** As a Spokbot user in a live voice conversation with one crew member, I want that crew member to hand the active call to another crew member mid-conversation, carrying the conversation context with it, so that I can reach the right specialist without hanging up, re-explaining myself, or losing the thread of the conversation.

**Difficulty:** 8 points. Sizing rationale: no live voice-call surface exists in the engine today, so the story spans real-time call session handling, cross-role context transfer, and user-visible handoff behaviour at once — high uncertainty and several unknowns to spike before the slice can shrink.

**Status:** Backlog — noted Dec 21, 2026 on Jesse's order (03:16 MST); not started.

**Acceptance criteria:**
1. Given a user in a live voice call with crew member A, When A determines another crew member B is the right specialist (or the user asks for B), Then A offers the handoff inside the call before it happens — a call is never transferred silently.
2. Given the user accepts the handoff (or A initiates it under a standing instruction the user set), When the transfer executes, Then B joins the same call and A leaves it, with no hang-up and no redial by the user.
3. Given the handoff completes, When B speaks first, Then B already holds the conversation context — who the user is, what they asked for, and what A had established or promised — and the user is never asked to re-explain.
4. Given B is unavailable or cannot join, When the handoff is attempted, Then the call stays with A, the user is told plainly, and the attempt is logged with its reason.
5. Given any handoff, When it finishes or fails, Then a receipt exists naming both crew members, the reason for the handoff, and the outcome, readable by the operator after the fact.
6. Given a handoff in progress, When the user says they want to stay with A, Then the transfer is cancelled and the call continues with A.

## Tests

Rollout harness: `tests/harness/US-FW-171.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-171.test-harness.mjs`. RED by design until the verification record exists. This story's criteria are live-verification criteria for a capability that is not built yet: the repeatable harness is the handoff drill itself (offer → transfer → context check → unavailable-target attempt → user-cancel attempt → receipt read-back), and its evidence record is `docs/launch-verification/US-FW-171-voice-handoff-verification.md`, which the harness pins.

**Background:** On Dec 21, 2026 (01:06 UTC) Elon announced Grok Bot-to-Bot transfer: Grok Bot can hand an active voice call from one Bot to another on iOS. The Spokbot mention watch armed the troll-bank T2 play on that announcement, and Jesse directed the capability itself into the Spokbot backlog the same night (Dec 21, 2026, 03:16 MST: "We need to make sure these user stories are added to the spokbot backlog"), under his standing parity doctrine — features a Grok Bot user would expect Spokbot to have get backlog stories. Verified Dec 21, 2026 against the full framework story store: no existing story covers a live voice call or a call handoff (US-FW-008 covers delegation routing in chat, a different surface). Split note: if no live voice-call leg exists when this story is picked up, that leg is an enabler to be written as its own story at pickup; this story is the handoff slice Jesse named.

## Tracking

- GitHub: `stories/US-FW-171-bot-to-bot-voice-call-handoff.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: task 3007, "US-FW-171 — Bot-to-bot live voice-call handoff between crew members" (Captain's Log project 45) — per-story task created Dec 21, 2026 for this story; capability-parity program coverage card 1978.
- Captain's Log: card 3007 (project 45, view 228, Backlog bucket) — created and read back Dec 21, 2026.
