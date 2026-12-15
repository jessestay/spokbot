# US-FW-065 — A crew's Postiz assigns Buffer-style queue slots itself, so queued posts spread across the day instead of bursting

**Story:** As an operator running a Spokbot crew, I want my crew's Postiz to assign the publish date itself when a post is queued — the next slot on the channel's grid that respects a hard minimum gap from the channel's other posts, the channel's daily cap when one is configured, and a stagger across the channels of a multi-channel set — so that queued posts spread across the day the way Buffer's queue does, with no external ledger or human date-picking in the loop.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-145-postiz-queue-guardrail.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-065.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-065.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/postiz-queue-guardrail.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/postizQueueGuardrail.js`
lands. The contract the tests pin is the queue-assignment
algorithm itself — the same algorithm the Postiz patch
implements in TypeScript inside Postiz (a pure slot
calculator: `nextQueueSlot` / `assignQueueSet` over a
per-channel queue configuration), so the crew's own tooling
and the patched Postiz can never drift apart on what "the
next slot" means:

- `DEFAULT_QUEUE_CONFIG`: the Rule 29 defaults — grid
  07:15 / 10:15 / 13:15 / 16:45 / 20:15 channel-local,
  `gapMinutes` 120, `dailyCap` null (no fixed cap; the
  grid and the gap bound the day), `staggerMinutes` 20,
  timezone `America/Denver`;
- `validateQueueConfig(config)` returns `{ ok, errors }`:
  a grid of at least one valid HH:MM time, a positive gap,
  a daily cap that is null or a positive integer, a
  non-negative stagger; every invalid field is named;
- `nextQueueSlot({ config, existing, after, staggerOffsetMinutes })`
  returns the first grid candidate (plus the stagger
  offset) at or after `after` that is at least `gapMinutes`
  from EVERY existing post on the channel and inside the
  configured daily cap for its day; a day with no valid
  candidate rolls to the next day — a post is never
  squeezed off-grid; no slot inside 15 days is a caller
  error (throws), never a silent off-grid date;
- `assignQueueSet({ config, channels, after })` assigns
  one slot per channel of a set: the lead channel takes
  its next slot, each following channel is searched with
  a stagger offset of its position × `staggerMinutes`, so
  a set fans out instead of landing everywhere at once;
- a post carrying several values (a Threads chain) is ONE
  assignment — chains consume exactly one slot;
- explicit-date scheduling is untouched: the calculator
  is only consulted for queue-mode posts, and a date the
  caller chose is never reassigned.

**Background:** Jesse's direction, 2026-11-30: "Let's
submit and add a patch to postiz that does this and ships
with spokbot. Same coding rules as spokbot." The "this"
is the master posting guardrail (Standing Rule 29 of the
social-media strategy, Jesse's order the same day: "make
Postiz operate like Buffer to spread things out… still
fit everything in a day but spread out"). Postiz was
inspected at the source before the rule was written: its
per-channel `postingTimes` and `GET /find-slot/:id` pick
the least-loaded configured time — no per-slot capacity,
no minimum gap, no stagger, no daily cap, no
at-or-after-requested-time semantics — and `POST /posts`
takes an explicit date with no queue mode. The interim
enforcement is therefore an external slot ledger
(`posting-slots/slots.py` in the income-growth-engine
goal) whose dates callers paste into Postiz by hand. This
story moves the logic INTO Postiz as a queue mode on post
creation, packages the patch with Spokbot
(`patches/postiz-queue-guardrail/`), and submits it
upstream to gitroomhq/postiz-app. Later on 2026-11-30
Jesse retired the fixed daily cap ("Increase the
capacity — there can never be too much as long as we're
consistent and spread out through the day"), so the cap
ships as a per-channel configuration that defaults to
none; the grid and the hard gap are the standing bounds.
Unlike the US-FW-053…US-FW-064 line, this story does NOT
queue behind Gate 3: Jesse ordered it built now, and its
implementation (the Postiz patch + this contract module)
proceeds on his explicit order.

**Acceptance criteria:**

1. Given a queue-mode post created with no explicit date, When Postiz assigns its publish date, Then the date is the next slot on the channel's grid at or after the requested time.
2. Given a channel with a post already scheduled, When a second queue-mode post is created for that channel, Then its slot is at least the configured minimum gap (default 2 hours) after the existing post, moving to a later grid slot when the nearest one is too close.
3. Given a channel whose remaining grid slots today all violate the gap, When a queue-mode post is created, Then it rolls to the next day's first valid grid slot and is never squeezed in off-grid.
4. Given one post fanned out to several channels as a set, When the queue assigns the legs, Then the lead channel takes its next slot and each following channel is offset by the configured stagger (default 20 minutes) times its position in the set.
5. Given a channel with a daily cap configured, When the day's assignments reach the cap, Then the next queue-mode post rolls to the next day; Given no cap configured, Then the grid and the gap alone bound the day and no post is refused for volume.
6. Given a queue-mode post whose value is a chain of several messages (a Threads chain), When its date is assigned, Then the whole chain consumes exactly one slot.
7. Given a post created with an explicit date (schedule mode), When it is saved, Then the queue never reassigns its date.
8. Given a channel's queue configuration changed in configuration (grid, gap, cap, stagger, timezone), When the next queue-mode post is created, Then the new configuration governs the assignment with no code change.

## Tracking

- GitHub: `stories/US-FW-065-postiz-queue-guardrail.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
