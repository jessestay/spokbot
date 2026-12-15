# US-FW-049 — Vikunja ships as a default bundled tool in the Spokbot install

**Story:** As a Spokbot operator, I want Vikunja bundled
as a default tool in the default Spokbot install —
configured per install against the Vikunja API — so that
every install gets a real work queue the crew plans and
updates against, instead of each install inventing its own
task tracking or the crew working from a board only one
server can see.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-129-vikunja-tool.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-049.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-049.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/vikunja-tool.test.js`
(jest) — written tests-first; RED until
`slack-agents/utils/vikunjaTool.js` lands. The unit contract
it pins (all transports injected; no network in the suite):

- `listTasks(projectId)` reads the project's tasks from the
  configured Vikunja instance through its API, with the
  per-install API token sent as a bearer credential;
- `createTask(projectId, { title })` creates the task, then
  reads the project back and returns the task only when the
  read-back contains it with the same title and state — the
  create response alone is never the proof (Jesse's
  post-publication verification rule, applied to tasks);
- `updateTask(taskId, patch)` applies the update, then
  re-reads the task and returns it only when the re-read
  shows the new state;
- fail-closed throughout: a rejected token (401) surfaces
  as a Vikunja failure and the token value never appears in
  any error message or log line; an unreachable instance is
  reported as a Vikunja failure — the tool never falls back
  to a local shadow queue;
- the tool is configured per install (Vikunja base URL +
  API token) and holds no install-specific value in code;
  construction without either value throws.

The Gate 4 acceptance test is live, not mocked (launch
driver, TOOL-INTEGRATION TEST ROSTER): connect via the
per-install config to a REAL Vikunja instance, create a
task, read it back, update it, and verify the state
round-trips. A mock-only pass does not count. Separately,
the PRE-LAUNCH SYNC GATE (GOAL.md, Backlog — Vikunja tool)
requires the shipped tool to be reconciled against Jesse's
current live Vikunja before launch, with a written sync
report; launch does not proceed on an unverified sync.

**Background:** Spokbot's wedge is verified work, and
Vikunja is already the team's task system of record — the
live instance on Jesse's server carries the crew's real
backlog (768 tasks). Vikunja is open-source and
self-hostable, which fits the local-first, LLM-agnostic
doctrine the same way Postiz and the Bridge do. Jesse's
direction, Nov 28, 2026: he deferred to the CEO as
architect; the decision is YES — Vikunja ships as a default
bundled tool, same doctrine as the Postiz tool and the
Bridge: a per-install-configured client against the
Vikunja API (base URL + API token per install), no fork of
Vikunja core. Builds start on Jesse's go-ahead; this story
and its tests are the wiring, not a build start.

**Acceptance criteria:**

1. Given a fresh Spokbot install, When the operator sets
   the Vikunja base URL and API token in the tool's config,
   Then the tool lists tasks from that install's Vikunja
   with no code change and no other install's values
   present.
2. Given a connected tool, When the crew creates a task
   through it, Then a read of the project afterwards
   contains the task with the same title and state — the
   create call's response alone is never treated as proof
   the task exists.
3. Given an existing task, When the crew updates it through
   the tool (title, done state, or other field), Then a
   re-read of the task shows the new state.
4. Given a wrong or missing API token, When a tool call is
   made, Then the call fails as a Vikunja failure and the
   token value appears in no error message or log line.
5. Given the configured Vikunja is unreachable, When a tool
   call is made, Then the failure is reported as a Vikunja
   failure — the tool never falls back to a local copy of
   the queue.
6. Given Jesse's current live Vikunja, When the pre-launch
   sync verification runs the shipped tool against it, Then
   task counts, states, and ID mapping reconcile between
   the live instance and the tool's model, and any mismatch
   is reported — launch does not proceed on an unverified
   sync.

## Tracking

- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call" (Captain's Log project 45) is the execution record of record for this tool-integration story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2105 (Spokbot Gate 4 + promotion call, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
- GitHub: `stories/US-FW-049-vikunja-tool.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
