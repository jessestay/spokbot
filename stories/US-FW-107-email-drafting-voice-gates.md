# US-FW-107 — Email drafting in the owner's voice, drafts only

**Story:** As a Spokbot owner, I want email drafted in my voice and saved as a draft for my review, so that outbound mail reads the way I write and nothing is ever sent without my approval.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-187-email-drafting.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-107.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-107.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/email-drafting.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/emailDrafting.js`
lands. The contract the tests pin:

- `compactMoney(text)` rewrites spelled-out magnitudes to
  compact form: "15.1 billion dollars" becomes "$15.1
  billion" and "2 million dollars" becomes "$2 million".
  Only the billion/million pattern is pinned.
- `findVoiceViolations(text)` returns an array of the
  violation kinds found, from: `em_dash` (an em dash is
  present), `semicolon` (a semicolon is present),
  `spelled_out_money` (a spelled-out magnitude the
  compactMoney rule covers), and `defensive_hedge` (the
  phrase "my read" used as a self-label, or "I label it
  that way").
- `isAddressedByName(draft)` returns false when
  `draft.recipient` is an internal id token (a token
  matching /^r-\d+$/ or a bare numeric draft id), and true
  when it is a name or an email address.
- `guardOutbound(action)` enforces drafts-only:
  `{ type: 'send', approval: null }` returns
  `{ allowed: false, reason: 'drafts_only' }`;
  `{ type: 'send', approval: { approvedBy: 'owner' } }`
  returns `{ allowed: true }`; `{ type: 'create_draft' }`
  always returns `{ allowed: true }`. Nothing sends
  without the owner's approval recorded on the action.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation drafts the owner's
email under two standing rules Spokbot does not yet encode.
First, the drafts-only rule: all email drafts land in the
owner's Gmail Drafts folder in his own account for his
review, and drafts are never sent by the agent. Second,
the owner's pitch-email language patterns, recorded
Dec 11, 2026 from the edits he made to a pitch email he
sent that day: first-person ownership of the offer, compact
money ("$15.1 billion," never spelled out), plain opinion
instead of a defensive hedge, no trailing explainer, and
concrete language over jargon at the ask — layered on the
standing human check that strips em dashes and semicolons
from copy in his name. Spokbot today has no voice gate and
no outbound guard: nothing stops a draft from carrying a
spelled-out magnitude, a hedge, or an internal recipient
id, and nothing mechanically refuses an unapproved send.
This story is only that gate layer: money compaction,
voice-violation detection, recipient check, and the
outbound guard. Draft creation in the mailbox follows in
the same fix loop.

**Acceptance criteria:**

1. Given draft text containing "15.1 billion dollars" or "2 million dollars", When the money is compacted, Then the text carries "$15.1 billion" or "$2 million" respectively.
2. Given draft text containing an em dash or a semicolon, When voice violations are checked, Then the result includes `em_dash` or `semicolon` respectively.
3. Given draft text containing a spelled-out magnitude the compactMoney rule covers, When voice violations are checked, Then the result includes `spelled_out_money`.
4. Given draft text that labels its own claim with "my read" or "I label it that way", When voice violations are checked, Then the result includes `defensive_hedge`.
5. Given a draft whose recipient is an internal id token, When the recipient is checked, Then it is not addressed by name; given a draft whose recipient is a name or an email address, When it is checked, Then it is addressed by name.
6. Given a send action with no recorded owner approval, When the outbound guard runs, Then it is refused with reason `drafts_only`.
7. Given a send action with the owner's approval recorded on the action, When the outbound guard runs, Then it is allowed; given a create-draft action, When the guard runs, Then it is always allowed.

**Definition of Success:** Every draft Spokbot produces passes the owner's voice gates — compact money, no em dashes or semicolons, no defensive hedge, addressed to a named recipient — and lands as a draft for the owner's review, while any send attempted without the owner's approval recorded on the action is mechanically refused.

## Tracking

- GitHub: `stories/US-FW-107-email-drafting-voice-gates.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
