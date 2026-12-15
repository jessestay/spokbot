# US-FW-045 — Any CEO harness connects to the Bridge as a thin client, with no Bridge changes

**Story:** As a Spokbot install owner, I want the
Bridge's `/api/sync/*` API to be the one integration surface
for whatever CEO harness I run — this app, Claude Duet,
OpenAI Dots, or a Slack client with approve/defer/dismiss
buttons — so that swapping the harness the CEO operates in
never requires changing, migrating, or rebuilding the
Bridge, and the board, its queue, and its history carry on
mid-flight.

**Difficulty:** 3 points.

**Tests:** `slack-agents/engine/features/us-125-bridge-harness-agnostic.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-045.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-045.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/bridge-client.test.js`
(jest, shared with US-FW-044) — written tests-first; RED
until `slack-agents/utils/bridgeClient.js` lands. The
harness-agnostic half of the contract it pins:

- the client is constructed from exactly two config values
  (API base URL + token) and no harness-specific settings;
- two clients constructed with different harness labels but
  the same base URL and token produce byte-identical requests
  for the same operation;
- the full surface the design doc promises is the whole
  client: decisions read/decide/add/delete, Ship's Log
  append, history read/append — nothing outside `/api/sync/*`
  is called.

**Background:** Jesse's doctrine, Nov 28, 2026: "The CEO
communication could be a setting placing it in Muse, or in
Claude Duet or OpenAI Dots or just Slack. This needs to work
agnostic of the harness we've set the CEO to operate in with
the user." The hosted Bridge already satisfies this on the
server side (the design doc's "Harness-agnostic by design"
section: the API neither knows nor cares which harness is
calling; the current Muse artifact is one thin adapter, not
a peer system). The failure mode this story guards is a
client that quietly hard-codes this harness — a client that
keeps its own copy of the queue, or speaks a private protocol
only one surface understands. The tests pin the client to
the public surface so a future harness swap is a config
change, not a project.

**Acceptance criteria:**

1. Given a new CEO harness with only the Bridge API base URL
   and the sync token, When it connects, Then it can read the
   decision queue, record decisions, add decisions, append
   Ship's Log entries, and read and append metrics history —
   with zero changes to the hosted Bridge.
2. Given two different harnesses connected to the same
   Bridge, When one approves a decision, Then the other reads
   the approval on its next queue read, from the same single
   state.
3. Given a client implementation, When its requests are
   inspected, Then every request goes to `/api/sync/*` with
   the `x-bridge-token` header, and no request depends on a
   capability of any one harness.
4. Given the operator swaps the CEO harness, When the swap
   completes, Then no Bridge data was migrated, exported, or
   re-entered — the new harness picks up the same board,
   queue, and history as they stand.

## Tracking

- GitHub: `stories/US-FW-045-bridge-harness-agnostic-api.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call" (Captain's Log project 45) is the execution record of record for this tool-integration story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2105 (Spokbot Gate 4 + promotion call, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
