# US-FW-046 — Crew updates move the staging Bridge with no human touching it

**Story:** As a Spokbot crew agent, I want to post my run's
work to the staging Bridge through its crew-update API —
a log entry at minimum, a mission status change when my
work moved a mission, and a decision request when I surface
something the owner must decide — and to verify the update
is present in the staging board's state afterwards, so that
the board reflects crew work on its own, and a human never
has to touch the board for it to be true.

**Difficulty:** 3 points.

**Tests:** `slack-agents/engine/features/us-126-bridge-crew-update.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-046.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-046.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/bridge-crew-update.test.js`
(jest) — written tests-first; RED until
`slack-agents/utils/bridgeCrew.js` lands. The contract it
pins (per the staging app's API.md):

- `postCrewUpdate({type, actor, title, detail})` posts to
  `/api/crew-update` with the Bearer crew token; types are
  `log`, `mission_status`, and `decision_add`;
- `postCrewUpdateAndVerify(...)` re-reads `GET /api/state`
  after posting and succeeds only when the posted entry is
  found in the returned state — a 200 from the POST alone is
  never treated as proof;
- a crew update is only ever addressed to the staging
  Bridge: the module's target is the staging base URL, and
  the live board's URL is rejected as a crew-update target.

**Background:** Jesse, Nov 27, 2026: the Bridge is included
in the Spokbot tests — updates by the crew must affect the
board, with no human touching it. The spokbot-launch-driver
has performed this contract by hand (curl over SSH) every
run since: post at least one `log` update to the STAGING
Bridge (127.0.0.1:4012 on spokbot-server, token
BRIDGE_STAGING_API_TOKEN in the staging framework .env),
then verify via `GET /api/state`. The live Bridge is Jesse's
board and must never receive crew updates. Doing this by
hand in a cron body is how it gets skipped or misaddressed;
this story makes it a tested module the driver and any crew
agent call. The staging app and its API contract already
exist (`<server-home>/bridge-staging/API.md` on the server);
the missing piece is the framework-side client and its
tests.

**Acceptance criteria:**

1. Given a completed unit of crew work, When the crew agent
   posts a `log` crew update to the staging Bridge, Then the
   entry appears in the staging board's state on re-read,
   with the agent as actor and the work and its verification
   in the detail.
2. Given only a 200 response from the crew-update POST, When
   the re-read state does not contain the entry, Then the
   update is reported as failed — never as posted.
3. Given a crew update addressed to the live Bridge URL,
   When the call is made, Then the client refuses before any
   network call: crew updates go to staging only.
4. Given the staging Bridge is down, When a crew update is
   attempted, Then the failure is surfaced with the staging
   target named, and nothing is posted to the live Bridge as
   a fallback.
5. Given a run that moved a mission or surfaced an
   owner-only decision, When the crew agent reports it, Then
   it sends `mission_status` or `decision_add` respectively,
   in addition to the `log` entry, and each is verified in
   state the same way.

## Tracking

- GitHub: `stories/US-FW-046-bridge-crew-update-contract.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call" (Captain's Log project 45) is the execution record of record for this tool-integration story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2105 (Spokbot Gate 4 + promotion call, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
