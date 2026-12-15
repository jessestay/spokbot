# US-FW-044 — The Bridge ships as a Spokbot component, and the hosted board is the only system of record

**Story:** As a Spokbot operator, I want the Bridge — the
operator board of decision queue, missions, Ship's Log, and
metrics history — to ship as a component of the default
Spokbot install, with the hosted Bridge app as the single
system of record, so that every install gets the same
command deck, and there is never a second board anywhere
whose state can drift from the first.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-124-bridge-board.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-044.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-044.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/bridge-client.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); the jest
suite is RED until `slack-agents/utils/bridgeClient.js` lands.
The client contract it pins:

- every call carries the `x-bridge-token` header and no other
  credential; the token never appears in an error message the
  client throws;
- `getDecisions()` reads `GET /api/sync/decisions` and returns
  the decision queue unchanged;
- `decide(slug, status)` posts `{slug, status}` to
  `POST /api/sync/decide`, and rejects a status outside
  open|approved|deferred|dismissed before any network call;
- `addDecision(...)`, `deleteDecision(slug)`, and
  `appendLog({title, detail})` map to their `/api/sync/*`
  endpoints with the documented payloads;
- `appendHistory({series, value, ...})` posts to
  `POST /api/sync/history`; `getHistory()` reads it back.

**Background:** The Bridge was built Nov 27–28, 2026 as a
hosted Node app (bridge.staynalive.com) plus a Muse artifact
mirror, and Jesse ruled on Nov 28 that the hosted Bridge is
the system and everything else is a client — and that the
Bridge is part of Spokbot (Mission Control built into
Spokbot, tested with Spokbot; the launch driver already posts
crew updates to the staging Bridge every run). What does not
exist yet is the Spokbot-side half: no bundled component, no
client module in the framework, no story, no tests. The
design of record is the goal's Bridge design doc
(macf-public-launch goal, hidden_files/bridge-DESIGN-2026-11-28.md):
state lives server-side in the hosted app; clients hold no
board state. This story covers the client + packaging half.
The server app itself already runs in production and staging;
bringing its source under the repo's test discipline is
US-FW-046's staging-contract half and the driver's standing
staging check.

**Acceptance criteria:**

1. Given a default Spokbot install, When the operator opens
   the Bridge surface, Then it reads the decision queue,
   missions, Ship's Log, and metrics history from the hosted
   Bridge app — the install holds no board state of its own.
2. Given any client of the Bridge, When it records an
   approval, Then it does so by calling `POST /api/sync/decide`
   on the hosted app, and a second client reading the queue
   afterwards sees the same status.
3. Given the sync token is wrong or missing, When a client
   call is made, Then the hosted app rejects it (401) and the
   client surfaces the failure without exposing the token
   value in any message or log line.
4. Given a decision status outside
   open|approved|deferred|dismissed, When `decide` is called,
   Then the client rejects it locally and no network call is
   made.
5. Given the hosted app is unreachable, When a client call is
   made, Then the failure is reported as a Bridge failure —
   the client never falls back to a local copy of the board.

## Tracking

- GitHub: `stories/US-FW-044-bridge-component.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call" (Captain's Log project 45) is the execution record of record for this tool-integration story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2105 (Spokbot Gate 4 + promotion call, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
