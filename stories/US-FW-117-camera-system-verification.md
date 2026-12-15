# US-FW-117 — A camera counts as live only on proof at every hop

**Story:** As a homeowner whose Spokbot crew watches my cameras, I want a camera to count as live only when its stream, its discovery, and its account login are each proven, so that the crew never reports a camera online on the strength of a frozen picture, a config entry, or a process that merely started.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-197-camera-verification.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-117.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-117.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/camera-verification.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/cameraVerification.js`
lands. The contract the tests pin:

- `verifyStreamLiveness(frameA, frameB)` takes two frame
  payloads (strings) captured seconds apart and returns
  `'live'` when both are present and differ, `'stale'`
  when both are present and identical (a frozen picture
  is not a live camera), and `'unknown'` when either
  frame is missing (null, undefined, or empty).
- `planCameraEnablement({ discovered, configured })`
  returns one entry per configured camera:
  `{ camera, status }`. `discovered` entries are
  `{ id, networkPresent }` from the account's own
  discovery; `configured` entries are camera ids. A
  configured camera the account never discovered is
  `'not_discovered'`. A discovered camera with
  `networkPresent` false is `'needs_physical_step'` — it
  needs power, a human step, named as such and never
  reported as online. A discovered camera with network
  presence is `'ready'`. Only cameras the account
  actually discovered can be enabled.
- `checkBridgeLogin(result)` returns `{ proven, reason }`.
  Login counts as proven only when the result carries an
  authenticated success from the account itself:
  `result.authenticated === true` and
  `result.fromAccount === true`, giving
  `{ proven: true, reason: 'authenticated_by_account' }`.
  A bridge process merely running, or a login attempt
  returning an error, gives `proven: false` with a reason
  saying why it is not proof.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation verifies the
owner's camera system hop by hop — it compares frames
taken seconds apart because a bridge can serve one frozen
frame forever, it enables only cameras the account itself
discovered, it names a camera that needs power as a
physical step for a human instead of calling it online,
and it treats a camera login as proven only on an
authenticated success from the account, never on a
running process or a hopeful status code. Spokbot can do
none of this today: this tree has no camera-verification
module, and nothing in it can distinguish a live stream
from a stale frame or a discovered camera from a
configured guess. This story is only that verification
contract, as pure functions over fake data; wiring it to
a live camera bridge follows separately.

**Acceptance criteria:**

1. Given two frame payloads captured seconds apart that differ, When stream liveness is verified, Then the result is `live`.
2. Given two frame payloads captured seconds apart that are identical, When stream liveness is verified, Then the result is `stale` — a frozen picture is not a live camera.
3. Given a missing frame on either side of the comparison, When stream liveness is verified, Then the result is `unknown`.
4. Given a configured camera that the account's discovery never returned, When camera enablement is planned, Then that camera is reported `not_discovered` and is not enabled.
5. Given a discovered camera with no network presence, When camera enablement is planned, Then that camera is reported `needs_physical_step`, naming the human power step, and is never reported as online.
6. Given a discovered camera with network presence that is also configured, When camera enablement is planned, Then that camera is reported `ready`.
7. Given a bridge login result carrying an authenticated success from the account itself, When the login is checked, Then it is reported proven.
8. Given a bridge result showing only that the process is running, or a login attempt that returned an error, When the login is checked, Then it is reported not proven, with a reason.

**Definition of Success:** The crew calls a camera live only on differing frames, enables only cameras the account discovered, names a powerless camera as a human physical step instead of online, and accepts a bridge login only on authenticated proof from the account — all pinned by the tests named above, with no live camera involved yet.

## Tracking

- GitHub: `stories/US-FW-117-camera-system-verification.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
