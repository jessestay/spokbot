# Requirements traceability — Spokbot framework

This document maps requirements to the stories that carry them and the
tests that prove them. It exists so a gap is a visible row, not a
discovery: every requirement area below names at least one story, and
every story names its BDD feature and TDD suite.

Two story layers work as one backlog:

- **Framework design stories** — `stories/US-FW-NNN-*.md`, each in
  Jesse's story standard (statement, difficulty, acceptance criteria,
  Definition of Success), each naming its tests.
- **Engine registry stories** — US-NNN entries in the engine story
  registry (`.user-stories.json`, runtime state held by the deployed
  instance, not by this tree). New registry entries are staged verbatim
  in the goal-side staging docs and added through the engine's story
  writer (`slack-agents/engine/userStories.js`) on the first run that
  touches the registry; the engine's own registry lint
  (`slack-agents/engine/storyLint.js`) verifies them there.

## Section A — Capability parity (Dec 11, 2026)

Requirement source: Jesse's capability-parity order, Dec 11, 2026 —
Spokbot must eventually handle, and do better, everything the Muse
operation manages for its owner. The full inventory, per-area "better"
definitions, and the phased roadmap live in the goal-side inventory
document (`spokbot-capability-parity-inventory-2026-12-11.md` in the
launch goal's files). The 23 stories below were authored Dec 11, 2026,
tests-first; every suite is RED until its module lands, which is the
correct state for unbuilt capabilities.

| # | Capability area | Story | Registry | BDD feature | TDD suite | Phase |
|---|---|---|---|---|---|---|
| 3 | Relationship memory: provenance, supersession, forget | US-FW-118 | US-198 | engine/features/us-198-relationship-memory.feature | engine/tests/relationship-memory.test.js | 1 |
| 4 | Email triage and the twice-daily digest | US-FW-106 | US-186 | engine/features/us-186-email-digest.feature | engine/tests/email-digest.test.js | 2 |
| 5 | Email drafting, owner voice, drafts-only rule | US-FW-107 | US-187 | engine/features/us-187-email-drafting.feature | engine/tests/email-drafting.test.js | 2 |
| 6 | Calendar management and guarded cross-system sync | US-FW-108 | US-188 | engine/features/us-188-calendar-sync.feature | engine/tests/calendar-sync.test.js | 2 |
| 7 | Direct-message concierge with standing instructions | US-FW-109 | US-189 | engine/features/us-189-dm-concierge.feature | engine/tests/dm-concierge.test.js | 2 |
| 9 | Social engagement sessions: caps, pacing, safety stops | US-FW-110 | US-190 | engine/features/us-190-engagement-session.feature | engine/tests/engagement-session.test.js | 4 |
| 10 | Scheduled dispatch evidence | US-FW-111 | US-191 | engine/features/us-191-dispatch-evidence.feature | engine/tests/dispatch-evidence.test.js | 4 |
| 12 | Growth experiment lifecycle: cells, bars, grade dates | US-FW-112 | US-192 | engine/features/us-192-experiment-lifecycle.feature | engine/tests/experiment-lifecycle.test.js | 3 |
| 13 | Job-application queue discipline | US-FW-113 | US-193 | engine/features/us-193-job-application-queue.feature | engine/tests/job-application-queue.test.js | 4 |
| 16 | Finance guardrail: the high-water-mark brake | US-FW-114 | US-194 | engine/features/us-194-finance-brake.feature | engine/tests/finance-brake.test.js | 3 |
| 17 | Payment-failure and suspension early warning | US-FW-115 | US-195 | engine/features/us-195-payment-warning.feature | engine/tests/payment-warning.test.js | 3 |
| 18 | Home automation operation | US-FW-116 | US-196 | engine/features/us-196-home-automation.feature | engine/tests/home-automation.test.js | 5 |
| 19 | Camera system verification | US-FW-117 | US-197 | engine/features/us-197-camera-verification.feature | engine/tests/camera-verification.test.js | 5 |
| 21 | Owed-work ledger and sweep | US-FW-119 | US-199 | engine/features/us-199-owed-work-ledger.feature | engine/tests/owed-work-ledger.test.js | 1 |
| 22 | Prediction register and grading | US-FW-120 | US-200 | engine/features/us-200-prediction-register.feature | engine/tests/prediction-register.test.js | 1 |
| 23 | Reporting integrity: counts and freshness | US-FW-121 | US-201 | engine/features/us-201-reporting-integrity.feature | engine/tests/reporting-integrity.test.js | 1 |
| 24 | Credential proof rule | US-FW-122 | US-202 | engine/features/us-202-credential-proof.feature | engine/tests/credential-proof.test.js | 1 |
| 25 | Deployed-artifact verification and premise preflight | US-FW-123 | US-203 | engine/features/us-203-artifact-verification.feature | engine/tests/artifact-verification.test.js | 1 |
| 26 | Site operations and restore-tested backups | US-FW-124 | US-204 | engine/features/us-204-site-operations.feature | engine/tests/site-operations.test.js | 5 |
| 27 | Standing watches: trigger-only reporting | US-FW-125 | US-205 | engine/features/us-205-standing-watch.feature | engine/tests/standing-watch.test.js | 4 |
| 28 | Approved purchasing inside a pre-approved spec | US-FW-126 | US-206 | engine/features/us-206-approved-purchasing.feature | engine/tests/approved-purchasing.test.js | 3 |
| 29 | Expert-network and survey applications | US-FW-127 | US-207 | engine/features/us-207-expert-applications.feature | engine/tests/expert-applications.test.js | 4 |
| 30 | Official-portal relay: read contents, verify assertions | US-FW-128 | US-208 | engine/features/us-208-portal-relay.feature | engine/tests/portal-relay.test.js | 2 |

Area numbers match the inventory document's numbering. Areas with no
row here were already covered before Dec 11, 2026 (Section B).

## Section B — Areas covered before the parity backlog

| Capability area (inventory #) | Carrying stories |
|---|---|
| Crew kernel: intake, delegation, package assembly (1) | US-FW-008, 012, 024–028, 031, 036–043, 050–052, 072–105; registry US-101–109 |
| Memory and continuity, core (2) | US-FW-010, US-FW-054, US-FW-055, US-FW-056, US-FW-063 |
| Social publishing (8) | US-FW-030, US-FW-047, US-FW-048, US-FW-065; registry US-113 |
| Content production and content gates (11) | US-FW-028, US-FW-058, US-FW-059, US-FW-068; registry US-110 |
| Outreach machines (14) | Registry US-120 |
| Finance monitoring and snapshots (15) | US-FW-061; registry US-119 |
| Job submission and the append-only applications ledger (13, core) | Registry US-111, US-112 |
| Message watch and triage (7, core) | US-FW-067; registry US-121 |
| Process discipline: story and gate kernel (20) | US-FW-003, US-FW-006, US-FW-007, US-FW-028; registry US-118 |
| Supervision, scheduling, self-healing (31) | US-FW-013, US-FW-018, US-FW-025, US-FW-032, US-FW-071; registry US-116, US-117, US-123 |
| Owner reporting and briefings (32) | US-FW-074 |
| Bridge board and crew updates | US-FW-044, US-FW-045, US-FW-046; registry US-124, US-125, US-126 |
| Bundled tools (Postiz, Vikunja) | US-FW-047, US-FW-049; registry US-127, US-129 |
| Per-role models and skills (kernel) | US-FW-053, US-FW-057, US-FW-062, US-FW-066, US-FW-092, US-FW-094 |

## Known gaps recorded, not hidden

- The older framework stories (US-FW-001…105) predate the Dec 11, 2026
  story standard and most carry no separate Definition of Success
  section. That is not a gap: Jesse clarified on Dec 11, 2026
  (23:55 MST) that "Definition of Success" MEANS the acceptance
  criteria — a story satisfies the requirement by carrying explicit
  acceptance criteria, and a separate section is never required.
  Re-audit under the corrected definition (Dec 11, 2026): of 126
  framework stories, 120 already carried proper acceptance criteria;
  6 (US-FW-038, US-FW-039, US-FW-040, US-FW-041, US-FW-042, US-FW-043)
  carried theirs only as prose inside their Tests paragraphs and were
  converted to structured Given/When/Then acceptance criteria the
  same night (formatting only, meaning unchanged); and ZERO stories
  have no acceptance criteria at all. Jesse's standing decision
  (Dec 11, 2026, 23:58 MST) is the pickup rule — "fix each story as
  it gets picked up for work": any story ever found to lack proper
  acceptance criteria gets them written when it is picked up, not in
  a separate retrofit. The named list of zero-criteria stories
  governed by that rule is currently EMPTY (re-audit, Dec 11, 2026);
  a pickup that finds a story missing criteria adds it to its work
  and notes it here.
- Registry entries US-186…US-208 are staged verbatim in the goal-side
  staging doc (`spokbot-stories-parity-2026-12-11.md`) and verified
  against the engine registry lint from that staging file; they enter
  the live registry through the story writer on the first
  registry-touching run, the same route the US-124…129 entries took.

## Section C — Story-completeness rollout (Dec 15, 2026)

The Dec 15, 2026 rollout (Captain's Log card 2285) reconciled
this store end to end; the full record is `stories/COVERAGE-MAP.md`.
What changed for traceability:

- Every framework story (now 137, with US-FW-138 release
  engineering and US-FW-139 instance upgrade/rollback authored
  in the rollout) carries a Tracking block and a resolvable
  Tests citation; story lint is clean over the whole store and
  acceptance-criteria coverage is 137/137 in Given/When/Then
  form.
- The registry fixture gained transformation 5
  (`tests/fixtures/build-fixture.mjs`): registry entries
  US-124…US-217 generated from the US-FW-044…US-FW-137 story
  documents, so the Section A/B registry references are now
  backed by fixture entries and the linkage lint (US-FW-007)
  reports 0 unlinked features, 0 unlinked tests, and 0 dangling
  references across the tree.
- Per-story criterion-evidence harnesses live in
  `tests/harness/` (123 files): 82 pass against built behavior,
  41 are RED by design and name the unbuilt module or artifact
  they wait on — the parity backlog of Section A chief among
  them. A RED harness is the traceability record for unbuilt
  scope; it is never reported as coverage.
- The instance store (`spokbot-instance-jesse/stories/`, 3
  stories) was reconciled in the same pass and has its own
  traceability document in that repo.

## Section D — Worf build (Dec 23, 2026)

Jesse's requirement, verbatim (Dec 23, 2026, 20:40 MST): Worf is an
executing Spokbot agent, built as part of Spokbot and fully tested,
and "All private data in Spokbot should go through worf first before
deciding what to do with it."

Traceability for that requirement:

- **US-FW-205** (Worf roster agent) → `slack-agents/agents/worf.js`,
  registry + routing wiring in `slack-agents/config.js`,
  `slack-agents/engine/directivePoll.js`, `slack-agents/index.js`,
  `slack-agents/utils/delegationHeader.js`,
  `slack-agents/utils/naturalLanguageIntake.js`; evidence:
  `slack-agents/tests/worf-agent.test.js` (green) and the Dec 23,
  2026 live poller-path proof (a CEO directive to Worf executed the
  remit and a real gate decision through the poller's own routing
  path — header parse, target resolution, agent load, delegation
  call — instead of dead-lettering).
- **US-FW-206** (the gate) → `hands/servers/worf-gate/` (policy.json,
  src/gateCore.js, index.js); evidence:
  `hands/servers/worf-gate/tests/gateCore.test.js` and
  `gateServer.test.js` (green), BDD in
  `hands/servers/worf-gate/features/us-fw-206-worf-gate.feature`.
- **US-FW-207** (fail-closed client + first wired flow) →
  `hands/servers/worf-gate/src/gateClient.js`,
  `slack-agents/utils/worfGateClient.js`, the startup gate check in
  `hands/servers/postiz-local/index.js`; evidence:
  `gateClient.test.js`, `slack-agents/tests/worf-gate-client.test.js`,
  `hands/servers/postiz-local/tests/postizGateWiring.test.js` (all
  green; postiz-local's pre-existing suites unregressed).
- **US-FW-208** (identity guardrail) → mitigations inside the gate
  core; evidence: `hands/servers/worf-gate/tests/gateIdentity.test.js`
  (green). The residual risk (claimed roles are unverified) is stated
  in the story and the gate README, never papered over.
- **US-FW-209…213** (bypass guardrail, full coverage, Federation
  decisions, unified Worf, retention/erasure) → filed with
  criterion-evidence harnesses `tests/harness/US-FW-209…213` (RED by
  design, per the Section A convention: a RED harness is the
  traceability record for unbuilt scope).
- Root probe: `tests/worfGateProbe.test.mjs` ties the build's cited
  files, wiring, and fast suites into the framework root suite.
- Four-way records: Vikunja tasks 3226–3234 (project 2), Captain's
  Log cards 3235–3243 (project 45), cross-linked by story ID in each
  story's Tracking block.
