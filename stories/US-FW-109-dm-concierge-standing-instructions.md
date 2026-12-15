# US-FW-109 — Cross-platform direct-message concierge with per-contact standing instructions

**Story:** As a Spokbot owner, I want my direct messages across platforms handled under each contact's standing instructions — business contacts get a drafted reply for my approval and personal contacts are surfaced as updates only — so that no business reply is missed and no personal conversation is ever answered for me.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-189-dm-concierge.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-109.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-109.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/dm-concierge.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/dmConcierge.js`
lands. The contract the tests pin:

- `classifyContactMode(contact)` returns the contact's
  standing mode: `concierge` (business contacts: watch,
  draft a reply, owner approves, then send) or
  `update_only` (personal contacts: surface the update,
  never draft, never reply).
- `planConciergeAction({ contact, message })` returns,
  for a concierge contact, `{ action: 'draft', draft:
  <string> }` with a drafted reply; for an `update_only`
  contact, `{ action: 'surface', draft: null }` — a draft
  for an update-only contact is a defect; for a message
  needing no response (a pure notification),
  `{ action: 'silent' }` only when the contact's standing
  instructions say so.
- The planner never returns a `send` action: sending
  always requires the owner's approval, which is not the
  planner's to give — no plan object ever carries
  `action: 'send'`.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation watches Messenger,
Instagram, Threads, LinkedIn, and Page inboxes with exactly
this split: business messages get concierge work — watched,
a reply drafted, the owner approves, then it sends — while
personal socials are update-only, surfaced to the owner and
never drafted or answered. It also keeps a warm-lead watch
in which a reply naming a budget is the live open item that
must surface the moment it lands. Spokbot has no equivalent:
nothing in this tree classifies a contact by standing mode
or plans a per-contact message action, and nothing
mechanically prevents a planner from drafting for a personal
contact or emitting a send. This story is only that planning
layer: mode classification and action planning under
standing instructions. The live inbox watches follow in the
same fix loop.

**Acceptance criteria:**

1. Given a business contact, When the contact's mode is classified, Then the mode is `concierge`.
2. Given a personal contact, When the contact's mode is classified, Then the mode is `update_only`.
3. Given a message from a concierge contact that needs a response, When an action is planned, Then the plan is a draft action carrying a drafted reply string.
4. Given a message from an update-only contact, When an action is planned, Then the plan surfaces the update with a null draft — a draft for an update-only contact never appears.
5. Given a pure notification message from a contact whose standing instructions say no response is needed, When an action is planned, Then the plan is silent.
6. Given any contact and any message, When an action is planned, Then the plan never carries a `send` action — sending always requires the owner's approval, which the planner cannot give.

**Definition of Success:** Every incoming direct message is planned under its contact's standing instructions: business contacts get a drafted reply held for the owner's approval, personal contacts are surfaced as updates with no draft ever produced, pure notifications go silent only where the standing instructions say so, and no plan the module emits can send anything on its own.

## Tracking

- GitHub: `stories/US-FW-109-dm-concierge-standing-instructions.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
