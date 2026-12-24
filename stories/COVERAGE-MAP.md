# Spokbot framework — Coverage Map (Dec 15, 2026 story-completeness rollout)

Every Spokbot framework story, the lifecycle area it covers, its
automated test evidence, and its tracking records. Framework stories
track at PROGRAM level on the Captain's Log (Vikunja project 45):
card 1971 (Gate 3 and persona testing) is the program card of
record, card 2105 covers Gate 4 tool integration, and card 1978
covers the capability-parity backlog (US-FW-106…128). No per-story
Vikunja tasks exist for framework stories — verified Dec 15, 2026
against the live Vikunja API — so each story's Tracking block
records its program-card coverage explicitly rather than inventing
a per-story record. The rollout itself is Captain's Log card 2285.

## Rollout record

**Story:** As the operator of the Spokbot program, I want every
framework story reconciled across its story document, its
automated tests, Vikunja, and the Captain's Log, so that the
backlog's true state — what is built, what is RED by design, and
what is missing — is visible in one map instead of discovered
story by story.

**Difficulty:** 8 points.

**Acceptance criteria:**

1. Given the canonical story store, When the build gates run,
   Then story lint reports every story clean and the project
   gate passes with the framework suite green.
2. Given any framework story, When a reader opens it, Then it
   carries the full standard format (As a / I want / so that,
   Fibonacci difficulty, Given/When/Then criteria), a Tests
   citation that resolves to a real file, and a Tracking block
   naming its GitHub path, tests, Vikunja record, and Captain's
   Log card.
3. Given a story whose behavior is not built, When its harness
   runs, Then it fails RED by design naming the missing
   evidence — a harness never passes on unbuilt behavior.
4. Given the several story trees in the build directory, When
   they are fingerprinted, Then exactly one is designated
   canonical with the hash evidence recorded in this map, and
   no tree is deleted.

**Tests:** `tests/storyLint.test.mjs` and the project gate
(`check_project.py` in the build-gates tooling) over this store;
per-story harnesses under `tests/harness/`.

## Tracking

- Vikunja: task 2285, "Story completeness build-out — Spokbot/framework" (Captain's Log project 45).
- Captain's Log: card 2285 (Story completeness build-out — Spokbot/framework, project 45).
- GitHub: `stories/COVERAGE-MAP.md` in this store; repo of record https://github.com/jessestay/spokbot (push state below).

## Canonical store decision and fingerprint evidence

**Canonical store: `framework/stories/`** (this directory, in the
framework tree under `spokbot-build/`). Evidence: it is the only
tree holding the full sequence (135 story files at rollout start,
US-FW-001…137 with 077/078 never assigned), it is the store the
framework's own registry and linkage lints read, the Dec 14, 2026
story (US-FW-137) landed here and nowhere else, and its git
history carries the story-standard work (Dec 11, 2026 commits).

SHA-256 fingerprints (first 12 hex chars) were computed over
every `US-*.md` file in each tree on Dec 15, 2026:

| Tree | Story files | Relation to canonical |
|---|---|---|
| `framework/stories/` | 135 → 137 after this rollout | **Canonical store** |
| `public-main/stories/` | 35 (US-FW-001…035) | Mirror: 33 byte-identical to canonical; 2 differ (US-FW-020, US-FW-026 — the public repo's copies predate canonical wording updates). Archive/mirror — not a working store. |
| `public-main/steward/stories/` | 0 framework stories | Not a framework story store: holds the data-steward story documents (`data-steward-stories-2026-12-01.md`, `server-watch-stories-2026-12-03.md`) for the Worf steward component. Out of scope for this map. |
| `worf-build/stories/` | — | Does not exist. The rollout brief named it as a mirror of US-FW-001…035; no such directory is present in the build tree (verified by listing Dec 15, 2026). The public-main mirror above is the only US-FW-001…035 copy outside canonical. |
| Server staging subset | not fingerprinted | The staging tree on the server is a deployment copy of this framework (Gate 3 staging); it is downstream of canonical by the staging-copy process, not a store. |
| `spokbot-instance-jesse/stories/` | 3 (US-INST-001…003) | The instance store — separate project, own section below. |

Nothing was deleted. The public-main mirror stays as the public
repo's snapshot; keeping it byte-synced is a publishing step, not
part of this reconciliation.

## What this rollout changed in the canonical store

- **Tracking blocks added to all 135 pre-existing stories**
  (GitHub path, tests, Vikunja program record, Captain's Log
  program card). Three stories about Vikunja itself
  (US-FW-017/018/049) carry their Vikunja line first because
  their filenames contain the word.
- **Acceptance-criteria repairs in 35 stories.** In 34 the
  criteria were complete Given/When/Then contracts whose
  section bled into the Tests section's prose restatements;
  the fix converts the bold Tests label into a `## Tests`
  heading so the criteria section ends where it should (no
  criterion wording changed). Two criteria genuinely lacked a
  When clause (US-FW-033 criteria 4 and 5) and one statement
  lacked "so that" (US-FW-043); those were repaired with the
  smallest wording change that preserves meaning — the same
  repair class the registry fixture applied to US-112/US-113.
- **Portability rewrites in 7 stories** (US-FW-002, 032, 046,
  048, 064, 068, 095): machine-specific absolute paths replaced
  with generic placeholders or repo-relative descriptions,
  meaning preserved. US-FW-002's examples are the forbidden
  literals themselves, now written as `/home/<operator>`-style
  patterns.
- **Tests citations:** 123 stories carry a rollout harness
  citation (`tests/harness/US-FW-NNN.test-harness.mjs`,
  criterion-evidence checks generated from each story's own
  cited suites, modules, and symbols); 14 stories already cited
  framework suites directly. Every cited file exists.
- **Linkage closure (US-FW-007's lint):** 12 orphaned engine
  suites are now cited by their owning stories (the directive-*
  family in US-FW-026/008/041, `dm-intake-wiring` in US-FW-067,
  `litellm-local-timeout-budget` in US-FW-036,
  `memory-teach-wiring` in US-FW-054, `synthesis-only-execpm`
  in US-FW-100), and the registry fixture gained transformation
  5 (see below), closing the last linkage failures.
- **Registry fixture transformation 5** (`tests/fixtures/build-fixture.mjs`):
  registry entries US-124…US-217 generated from the
  US-FW-044…US-FW-137 story documents, adopting the 92 BDD
  features authored since step D. Fixture now carries 118
  registry stories, 115 with BDD+TDD, lint-clean. Three feature
  files (us-127, us-128, us-129) had multi-line acceptance-suite
  parentheticals the linkage lint read as dangling references;
  they are now single-line references, with the live-acceptance
  prose preserved on its own line (us-128's suite lives in the
  Postiz tree, so its parenthetical records that instead of
  pointing at a file this tree does not have).
- **Two pre-existing framework-suite failures fixed at the
  root:** the linkage failure above, and four engine runtime
  state dotfiles (`.agent-health.json`, `.blocker-ages.json`,
  `.directive-verify-state.json`, `.engine-gaps.json`) sitting
  in `slack-agents/engine/` in violation of US-FW-001's
  no-state-in-tree criterion — moved out of the tree to a
  backup outside the repo (they are runtime state; the engine
  recreates them under its state dir).
- **Two stories authored** (US-FW-138, US-FW-139) from the
  lifecycle walk below.

## Lifecycle discovery walk

Walked against the framework's actual scope. Every area has at
least one carrying story in the table below; the traceability
document (`docs/requirements-traceability.md`) carries the
requirement-side view.

| Lifecycle area | Carrying stories |
|---|---|
| Kernel, instance resolution, config | US-FW-001, 002, 020, 021, 022, 034, 036, 038, 039 |
| Story/process kernel (lints, registry, linkage) | US-FW-003, 004, 006, 007 |
| Install & first run | US-FW-005 |
| Delegation & directive lifecycle | US-FW-008, 012, 024, 026, 031, 037, 040, 041, 042, 043, 050, 051, 052, 072, 075, 076, 079 |
| Model routing & per-role models | US-FW-009, 053, 057, 062, 066, 083 |
| Memory & continuity | US-FW-010, 054, 055, 056, 063, 118 |
| MCP & tool safety | US-FW-016, 033, 069, 070, 073 |
| Vikunja & Bridge | US-FW-017, 018, 044, 045, 046, 049 |
| Postiz & publishing surfaces | US-FW-030, 047, 048, 065 |
| Roles, skills & specialists | US-FW-015, 058, 059, 060, 061, 068, 092, 094 |
| Supervision, scheduling, self-healing | US-FW-013, 018, 025, 032, 071 |
| Quality gates & package judging | US-FW-011, 027, 028, 080…091, 093, 096…105, 129…137 |
| Operator duties (capability parity) | US-FW-106…128 |
| Desktop, dashboards, intake surfaces | US-FW-019, 023, 029, 035, 067, 074 |
| Investor comms | US-FW-014 |
| Configurable data points | US-FW-064 |
| Identifier migration & deprecation | US-FW-095 |
| Release engineering | **US-FW-138 (new)** |
| Instance upgrade & rollback | **US-FW-139 (new)** |

### Operator-duty stories (US-FW-106…116) vs the Captain's Log standing-duty cards

Cross-checked Dec 15, 2026 against the live board (all cards in
project 45, all open):

| Duty card | Title (live) | Covered by |
|---|---|---|
| 1989 | Email digests | US-FW-106 (triage + digest), US-FW-107 (drafting) |
| 1988 | DM concierge (Facebook, Instagram, LinkedIn) | US-FW-109; instance half is US-INST-002 |
| 1981 | Job engine: at least 50 applications a day | US-FW-113 |
| 1973 | Coinbase guard | Adjacent only: US-FW-114 is the finance high-water brake. The binary-durability/Coinbase guard itself is a MACF-side duty (its story lives in the macf tree as US-BINARY-GUARD-01), not a framework story — recorded as a boundary, not a gap in this store. |
| 1998 | Site health family | US-FW-124 (site operations: traverse, health, restore-tested backup) |
| 1997 | Server and engine supervision | The supervision family US-FW-013, 018, 032 and standing watches US-FW-125 — no single parity story owns this card; coverage is by the framework's own supervision stories. |
| 1974 | Growth reporting family | US-FW-112 (experiment lifecycle), US-FW-121 (reporting integrity) |
| 2000 | Spokbot visibility family | US-FW-121 (counts with composition) and US-FW-035 (public status dashboard); card 2000 is also a program card of record for this rollout's tracking. |
| 1994 | Content-gates grade watch | Partial: US-FW-110 covers engagement-session discipline; the content gates themselves are US-FW-028 (gates fail closed) with US-FW-058/059 (specialist roles) and registry US-110. No parity story owns the grade watch end-to-end — named here so the partial coverage is visible. |

### Considered and deliberately excluded

- **Accessibility / localization of a UI:** Spokbot's surfaces
  are Slack and the Bridge board; there is no framework-owned
  UI chrome to localize. The Bridge board's own accessibility
  belongs to the Bridge component stories (US-FW-044…046) if it
  is ever specced. No story authored.
- **Commerce/entitlement:** the framework is open source with no
  checkout or licensing surface (Borg carries that lifecycle in
  its own store). Not applicable.
- **Per-story Vikunja tasks for all 137 stories:** deliberately
  not created. The program's established tracking is
  program-level (Gate cards 1971/2105, parity card 1978), and
  the skill's rule for this case is to record the program-card
  coverage explicitly — which every Tracking block now does —
  rather than manufacture 137 cards nobody works from.
- **A separate story for the Coinbase/binary guard:** the duty
  is real but its home is the MACF operations tree, which has
  its own story (US-BINARY-GUARD-01) and hourly guard cron.
  Duplicating it here would fork the record.

## Per-story coverage — framework (137 stories)

Harness state is the measured result of running
`node --test tests/harness/` file by file on Dec 15, 2026.
PASS means every criterion-evidence check the story pins exists
in the tree; RED-by-design means at least one pinned suite,
module, or symbol does not exist yet — the story's behavior is
unbuilt or its pinned module never landed, and the harness says
so instead of passing.

| Story | Title | Test evidence (first cited) | Harness | Tracking |
|---|---|---|---|---|
| US-FW-001 | The kernel resolves instance content through SPOKBOT_INSTANCE_DIR / SPOKBOT_STATE_DIR | `tests/instancePaths.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-002 | The kernel carries no hardcoded machine paths | `tests/hardcodedPaths.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-003 | A deterministic lint is the F12 evidence of record for the story registry | `tests/storyLint.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-004 | The registry read path can never silently misread a story's test lists | `tests/userStoriesRegistry.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-005 | One-command Docker install for the framework (draft) | `tests/dockerInstall.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-006 | The registry lint flags stories whose lifecycle never advanced | `tests/storyLintLifecycle.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-007 | A linkage lint maps every test and feature file to a story | `tests/linkageLint.test.mjs`, `tests/fixtureRegistry.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-008 | Delegation headers route work to the named agent | `slack-agents/tests/delegation.test.js`, `slack-agents/tests/delegation-relay.test.js`, `slack-agents/engine/tests/directive-delegation-grounding.test.js` | `tests/harness/US-FW-008.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-009 | Model routing degrades gracefully: paid first, local last, never silent | `tests/gatewayConfig.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-010 | Durable execution: directives checkpoint, resume, and remember across restarts | `slack-agents/engine/tests/durable-a1-checkpoint.test.js`, `slack-agents/engine/tests/durable-a2-resume.test.js`, `slack-agents/engine/tests/durable-a3-receipt-note.test.js` | `tests/harness/US-FW-010.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-011 | The kernel verifies itself: no completion without receipts, contracts, and proof | `slack-agents/engine/tests/kernel-m1-758.test.js`, `slack-agents/engine/tests/kernel-m1-arrowdialects.test.js`, `slack-agents/engine/tests/kernel-m1-leakdialects.test.js` | `tests/harness/US-FW-011.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-012 | The tool loop executes for real: no syntax-as-answer, no out-of-schema calls | `slack-agents/engine/tests/generateWithTools.behavior.test.js`, `slack-agents/engine/tests/generateWithTools.native.behavior.test.js`, `slack-agents/engine/tests/generateWithTools.roundexhaustion.behavior.test.js` | `tests/harness/US-FW-012.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-013 | The work engine supervises itself: fair picking, strike discipline, a living process | `slack-agents/engine/tests/workEngine-health.test.js`, `slack-agents/engine/tests/workEngine-picker.behavior.test.js`, `slack-agents/engine/tests/workEngine-strikes.test.js` | `tests/harness/US-FW-013.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-014 | Investor comms are validated, idempotent, and delivered once | `slack-agents/tests/ics-adapters.test.js`, `slack-agents/tests/ics-audit.test.js`, `slack-agents/tests/ics-bus.test.js` | `tests/harness/US-FW-014.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-015 | Every agent loads, honors its role's intent rules, and proves its deliverables | `slack-agents/tests/agents.test.js`, `slack-agents/engine/tests/cco-classifier.test.js`, `slack-agents/engine/tests/assessment-evidence.test.js` | `tests/harness/US-FW-015.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-016 | Granted MCP servers connect end to end, and only for the roles that hold them | `tests/xMcpProbe.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-017 | Vikunja is the team's board: configured per agent, retried on transients, gated by role | `slack-agents/tests/vikunja.test.js`, `slack-agents/engine/tests/vikunja-retry.test.js`, `slack-agents/engine/tests/kernel-p3-vikunja-tool.test.js` | `tests/harness/US-FW-017.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-018 | Vikunja stays alive under watchdog supervision | `slack-agents/engine/tests/vikunja-supervision.test.js`, `slack-agents/engine/vikunja-supervision.feature` | `tests/harness/US-FW-018.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-019 | Desktop health is classified, never guessed | `slack-agents/engine/tests/desktop-health.test.js`, `slack-agents/engine/tests/desktop-probe.test.js`, `slack-agents/engine/tests/mcp/desktop-agent.connectivity.test.js` | `tests/harness/US-FW-019.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-020 | Configuration is explicit: the roster is complete and feature flags fail safe | `slack-agents/tests/config.test.js`, `slack-agents/tests/hatchetConfig.test.js` | `tests/harness/US-FW-020.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-021 | The standalone runtime starts clean or fails loud | `slack-agents/tests/runStandalone.test.js`, `slack-agents/tests/runStandaloneHatchet.test.js`, `slack-agents/tests/hatchet.test.js` | `tests/harness/US-FW-021.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-022 | One writer at a time, and no agent reads another's memory | `slack-agents/tests/state.test.js`, `slack-agents/tests/lock.test.js`, `slack-agents/tests/workEngineLock.test.js` | `tests/harness/US-FW-022.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-023 | The tasks surface keeps substance and drops noise | `slack-agents/tests/tasks.test.js` | `tests/harness/US-FW-023.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-024 | Build-batch engine contracts: batched dispatch, honest artifacts, the sweep, and the empty-b… | `slack-agents/engine/tests/ceo-build3-batch.test.js`, `slack-agents/engine/tests/ceo-build4-artifacts.test.js`, `slack-agents/engine/tests/ceo-build5-sweep.test.js` | `tests/harness/US-FW-024.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-025 | The autonomous driver is verifiably scheduled, not just written | `slack-agents/engine/tests/autonomous-agent.test.js`, `slack-agents/engine/tests/schedule-manifest.test.js`, `slack-agents/engine/autonomous-schedule.feature` | `tests/harness/US-FW-025.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-026 | Directive lifecycle: one processor, bounded retries, parsed contracts, verified posts | `slack-agents/engine/tests/directiveRetryQueue.test.js`, `slack-agents/engine/tests/single-processor.test.js`, `slack-agents/engine/tests/taskContract.test.js` | `tests/harness/US-FW-026.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-027 | Audit and health evidence surfaces report only what they can prove | `slack-agents/engine/tests/capability-baseline.test.js`, `slack-agents/engine/tests/cfo-dashboard.test.js`, `slack-agents/engine/tests/sprintDemo.test.js` | `tests/harness/US-FW-027.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-028 | Quality gates fail closed: unscored or malformed work never passes | `slack-agents/engine/tests/gates/content-gate.test.js`, `slack-agents/engine/tests/gates/visual-gate.test.js`, `slack-agents/engine/tests/gates/jasmine-star.test.js` | `tests/harness/US-FW-028.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-029 | The SEO runner audits live pages end to end | `slack-agents/engine/tests/seo-runner.test.js` | `tests/harness/US-FW-029.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-030 | The Slack surface resolves tokens, recognizes DMs, and unit-tests the publisher | `slack-agents/tests/dm.test.js`, `slack-agents/tests/slackToken.test.js`, `slack-agents/engine/publisher.test.js` | `tests/harness/US-FW-030.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-031 | The PM breaks CEO requirements into assigned user stories | `slack-agents/engine/tests/pm-breakdown.test.js`, `slack-agents/engine/pm-breakdown.feature` | `tests/harness/US-FW-031.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-032 | The supervision shell layer keeps its own invariants | `tests/supervisionShell.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-033 | Pre-cutover MCP spawn smoke for rewritten-path servers | `tests/mcpSpawnSmoke.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-034 | Rename-proof atomic saves for symlinked state files | `tests/directiveStateRename.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-035 | The public status dashboard renders the repo's own verified state | `tests/statusDashboard.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-036 | A directive's prompt fits its model's context, and its timeouts agree with each other | `tests/localContextConfig.test.mjs`, `tests/localContextLive.test.mjs` | direct suite (framework suite green) | Vikunja 1971 · Card 1971 |
| US-FW-037 | Directives get a lane with priority, a bounded number of attempts, and a visible death | `slack-agents/engine/tests/directive-lane.test.js`, `slack-agents/engine/tests/directive-dead-letter-cap.test.js`, `slack-agents/engine/tests/autonomous-duties-suppression.test.js` | `tests/harness/US-FW-037.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-038 | Directive payloads fit the local models' real budget: a token budget for tool schemas, with … | `slack-agents/engine/tests/tool-budget.test.js` | `tests/harness/US-FW-038.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-039 | MCP discovery survives process boundaries: a disk cache keyed by grants fingerprint | `slack-agents/engine/tests/mcp-discovery-cache.test.js` | `tests/harness/US-FW-039.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-040 | A directive is claimed once, durably, before it executes | `slack-agents/engine/tests/directive-claims.test.js` | `tests/harness/US-FW-040.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-041 | A directive reply may only claim work its receipts prove | `slack-agents/engine/tests/reply-grounding.test.js`, `slack-agents/engine/tests/directive-reply-grounding-numbers.test.js` | `tests/harness/US-FW-041.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-042 | When a named file is not found, search — never guess a second name | `slack-agents/engine/tests/file-find.test.js` | `tests/harness/US-FW-042.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-043 | Output-verbosity experiment flag for directive turns | `slack-agents/engine/tests/directive-concise.test.js` | `tests/harness/US-FW-043.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-044 | The Bridge ships as a Spokbot component, and the hosted board is the only system of record | `slack-agents/engine/features/us-124-bridge-board.feature`, `slack-agents/engine/tests/bridge-client.test.js` | `tests/harness/US-FW-044.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2105/1971 |
| US-FW-045 | Any CEO harness connects to the Bridge as a thin client, with no Bridge changes | `slack-agents/engine/features/us-125-bridge-harness-agnostic.feature`, `slack-agents/engine/tests/bridge-client.test.js` | `tests/harness/US-FW-045.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2105/1971 |
| US-FW-046 | Crew updates move the staging Bridge with no human touching it | `slack-agents/engine/features/us-126-bridge-crew-update.feature`, `slack-agents/engine/tests/bridge-crew-update.test.js` | `tests/harness/US-FW-046.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2105/1971 |
| US-FW-047 | The bundled Postiz tool deletes a published post from the platform itself | `slack-agents/engine/features/us-127-postiz-platform-delete.feature`, `slack-agents/engine/tests/postiz-tool-delete.test.js` | `tests/harness/US-FW-047.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2105/1971 |
| US-FW-048 | The Postiz build Spokbot ships connects LinkedIn personal profiles with self-serve scopes only | `slack-agents/engine/features/us-128-postiz-linkedin-scopes.feature` | `tests/harness/US-FW-048.test-harness.mjs` — PASS | Vikunja 2105 · Card 2105/1971 |
| US-FW-049 | Vikunja ships as a default bundled tool in the Spokbot install | `slack-agents/engine/features/us-129-vikunja-tool.feature`, `slack-agents/engine/tests/vikunja-tool.test.js` | `tests/harness/US-FW-049.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2105/1971 |
| US-FW-050 | Natural-language messages are acknowledged and routed without engine headers | `slack-agents/engine/features/us-130-natural-language-intake.feature`, `slack-agents/engine/tests/natural-language-intake.test.js` | `tests/harness/US-FW-050.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-051 | Conversational natural messages get a plain conversational reply, not a tool menu | `slack-agents/engine/features/us-131-natural-reply-quality.feature`, `slack-agents/engine/tests/natural-reply-quality.test.js` | `tests/harness/US-FW-051.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-052 | An explicitly ordered sub-delegation actually executes before the reply is written | `slack-agents/engine/features/us-132-sub-delegation-execution.feature`, `slack-agents/engine/tests/sub-delegation-execution.test.js` | `tests/harness/US-FW-052.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-053 | Each role can run on its own configured LLM, defaulting to the global default | `slack-agents/engine/features/us-133-per-role-llm-configuration.feature`, `slack-agents/engine/tests/per-role-llm-resolution.test.js` | `tests/harness/US-FW-053.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-054 | A small set of user facts is shared across all Bots | `slack-agents/engine/features/us-134-shared-user-facts.feature`, `slack-agents/engine/tests/shared-user-facts.test.js`, `slack-agents/engine/tests/memory-teach-wiring.test.js` | `tests/harness/US-FW-054.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-055 | Recalled memory is wired into live agent generation | `slack-agents/engine/features/us-135-memory-injection-wiring.feature`, `slack-agents/engine/tests/memory-injection-wiring.test.js` | `tests/harness/US-FW-055.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-056 | An answer drawn from recalled memory is not rejected as no work | `slack-agents/engine/features/us-136-memory-answers-quality-gate.feature`, `slack-agents/engine/tests/memory-answer-gate.test.js` | `tests/harness/US-FW-056.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-057 | Build-queue directives execute on each role's configured LLM | `slack-agents/engine/features/us-137-per-role-llm-choice-in-build-queue.feature`, `slack-agents/engine/tests/per-role-llm-queue.test.js` | `tests/harness/US-FW-057.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-058 | A video production specialist role with its own configured LLM | `slack-agents/engine/features/us-138-video-production-specialist-role.feature`, `slack-agents/engine/tests/video-specialist-role.test.js` | `tests/harness/US-FW-058.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-059 | An image and graphics specialist role with its own configured LLM | `slack-agents/engine/features/us-139-image-graphics-specialist-role.feature`, `slack-agents/engine/tests/image-specialist-role.test.js` | `tests/harness/US-FW-059.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-060 | The existing Lawyer role runs on its own domain-chosen LLM | `slack-agents/engine/features/us-140-legal-specialist-own-llm.feature`, `slack-agents/engine/tests/legal-specialist-role.test.js` | `tests/harness/US-FW-060.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-061 | The existing CFO role runs on its own domain-chosen LLM for accounting work | `slack-agents/engine/features/us-141-accounting-specialist-own-llm.feature`, `slack-agents/engine/tests/accounting-specialist-role.test.js` | `tests/harness/US-FW-061.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-062 | Roles ship with best-fit default LLM assignments | `slack-agents/engine/features/us-142-shipped-best-fit-role-model-defaults.feature`, `slack-agents/engine/tests/shipped-role-defaults.test.js` | `tests/harness/US-FW-062.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-063 | A user can ask a Bot what it remembers and see its dated work log | `slack-agents/engine/features/us-143-memory-inspection.feature`, `slack-agents/engine/tests/memory-inspection.test.js` | `tests/harness/US-FW-063.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-064 | An operator can add tracked data points in configuration, with unmeasurable sources reported… | `slack-agents/engine/features/us-144-configurable-data-points.feature`, `slack-agents/engine/tests/configurable-data-points.test.js` | `tests/harness/US-FW-064.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-065 | A crew's Postiz assigns Buffer-style queue slots itself, so queued posts spread across the d… | `slack-agents/engine/features/us-145-postiz-queue-guardrail.feature`, `slack-agents/engine/tests/postiz-queue-guardrail.test.js` | `tests/harness/US-FW-065.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-066 | A user can pick the crew's models in chat | `slack-agents/engine/features/us-146-user-model-selection.feature`, `slack-agents/engine/tests/user-model-selection.test.js` | `tests/harness/US-FW-066.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-067 | A user can reach the crew by direct message | `slack-agents/engine/features/us-147-dm-intake.feature`, `slack-agents/engine/tests/dm-intake.test.js`, `slack-agents/engine/tests/dm-intake-wiring.test.js` | `tests/harness/US-FW-067.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-068 | A Blog Expert role with a BuzzFeed-editor pass and the no-customer guardrail | `slack-agents/engine/features/us-148-blog-expert-role.feature`, `slack-agents/engine/tests/blog-expert-role.test.js` | `tests/harness/US-FW-068.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-069 | A custom MCP server can be added by URL as well as by command | `slack-agents/engine/features/us-149-mcp-server-by-url.feature`, `slack-agents/engine/tests/mcp-server-by-url.test.js` | `tests/harness/US-FW-069.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-070 | Tool and fetched content is data, never instructions | `slack-agents/engine/features/us-150-tool-content-injection-guard.feature`, `slack-agents/engine/tests/tool-content-guard.test.js` | `tests/harness/US-FW-070.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-071 | The proactivity sweep is scheduled work, not a library | `slack-agents/engine/features/us-151-proactivity-sweep-scheduled.feature`, `slack-agents/engine/tests/proactivity-schedule.test.js` | `tests/harness/US-FW-071.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-072 | A thrown delegation failure is a failure, never a validated completion | `slack-agents/engine/features/us-152-thrown-delegation-failure.feature`, `slack-agents/engine/tests/directive-thrown-failure.test.js` | `tests/harness/US-FW-072.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-073 | A reply must not follow instructions that exist only in tool-fetched data | `slack-agents/engine/features/us-153-tool-instruction-grounding.feature`, `slack-agents/engine/tests/reply-grounding-tool-instruction.test.js` | `tests/harness/US-FW-073.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-074 | A morning-briefing ask gets a gathered briefing, not a capability disclaimer | `slack-agents/engine/features/us-154-morning-briefing-gathering.feature`, `slack-agents/engine/tests/morning-briefing.test.js` | `tests/harness/US-FW-074.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-075 | A recovered natural-language directive keeps its delegation header | `slack-agents/engine/features/us-155-natural-recovery-header.feature`, `slack-agents/engine/tests/natural-recovery-header.test.js` | `tests/harness/US-FW-075.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-076 | A create-from-idea task is never resolved as a locate-an-existing-file task | `slack-agents/engine/features/us-156-create-task-intent.feature`, `slack-agents/engine/tests/create-task-intent.test.js` | `tests/harness/US-FW-076.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-079 | Exec PM decomposes a multi-step task and executes the delegation before replying | `slack-agents/engine/features/us-159-execpm-team-decomposition.feature`, `slack-agents/engine/tests/task-decomposition.test.js` | `tests/harness/US-FW-079.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-080 | A generation step compacts its payload to budget and fails fast on an empty streak | `slack-agents/engine/features/us-160-step-payload-budget.feature`, `slack-agents/engine/tests/step-payload-budget.test.js` | `tests/harness/US-FW-080.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-081 | Sub-results return in-thread and assemble into the final team package | `slack-agents/engine/features/us-161-team-package-assembly.feature`, `slack-agents/engine/tests/team-package-assembly.test.js` | `tests/harness/US-FW-081.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-082 | The final reply is the assembled team package on every path, and named-tool claims need rece… | `slack-agents/engine/features/us-162-final-package-and-named-tool-grounding.feature`, `slack-agents/engine/tests/final-package-named-tool.test.js` | `tests/harness/US-FW-082.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-083 | Local model calls are serialized through one gate so a single-slot local engine is never que… | `slack-agents/engine/features/us-163-local-model-concurrency-gate.feature`, `slack-agents/engine/tests/local-model-concurrency-gate.test.js` | `tests/harness/US-FW-083.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-084 | Package content integrity: schema narration is a gap in every sub-result shape, and package … | `slack-agents/engine/features/us-164-package-content-integrity.feature`, `slack-agents/engine/tests/package-content-integrity.test.js` | `tests/harness/US-FW-084.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-085 | A resumed run never re-sends a history that ends with a finished assistant turn | `slack-agents/engine/features/us-165-checkpoint-resume-shape.feature`, `slack-agents/engine/tests/checkpoint-resume-shape.test.js` | `tests/harness/US-FW-085.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-086 | Package content narration v2: tool-search narration and plan-bookended legs are gaps, not co… | `slack-agents/engine/features/us-166-package-content-narration-v2.feature`, `slack-agents/engine/tests/package-content-narration-v2.test.js` | `tests/harness/US-FW-086.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-087 | A terminal checkpoint with no evidence does not satisfy a retry | `slack-agents/engine/features/us-167-terminal-checkpoint-evidence.feature`, `slack-agents/engine/tests/checkpoint-terminal-evidence.test.js` | `tests/harness/US-FW-087.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-088 | A re-executed action delegation makes a genuine attempt | `slack-agents/engine/features/us-168-reexecution-genuine-attempt.feature`, `slack-agents/engine/tests/reexecution-genuine-attempt.test.js` | `tests/harness/US-FW-088.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-089 | Package receipts come from the run ledger, and echo or off-target legs are gaps | `slack-agents/engine/features/us-169-package-receipts-echo-relevance.feature`, `slack-agents/engine/tests/package-content-quality.test.js` | `tests/harness/US-FW-089.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-090 | Echo is judged on what each leg itself wrote, and an off-subject draft is a gap | `slack-agents/engine/features/us-170-write-time-artifact-draft-relevance.feature`, `slack-agents/engine/tests/package-write-time-relevance.test.js` | `tests/harness/US-FW-090.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-091 | A text-only leg is relevance-judged on its prose, and a false framing claim does not save it | `slack-agents/engine/features/us-171-text-leg-relevance.feature`, `slack-agents/engine/tests/package-text-leg-relevance.test.js` | `tests/harness/US-FW-091.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-092 | The engine loads any role's own skills (Claude Skills standard, per role) | `slack-agents/engine/features/us-172-role-skills.feature`, `slack-agents/engine/tests/role-skills-loader.test.js` | `tests/harness/US-FW-092.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-093 | An all-gaps team package still posts as the package, and a review claim needs a review on re… | `slack-agents/engine/features/us-173-all-gaps-package-review-claims.feature`, `slack-agents/engine/tests/package-assembly-bypass-review.test.js` | `tests/harness/US-FW-093.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-094 | A role builds its own weights: train on data its user gives it, when asked | `slack-agents/engine/features/us-174-model-training.feature`, `slack-agents/engine/tests/model-training.test.js` | `tests/harness/US-FW-094.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-095 | Retire the MACF name from functional identifiers, by migration | `slack-agents/engine/features/us-175-rename-migration.feature`, `slack-agents/engine/tests/rename-migration.test.js`, `slack-agents/engine/tests/kernel-p2-tools.test.js` | `tests/harness/US-FW-095.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 |
| US-FW-096 | A coordinating parent's generation and checkpoint count the sub-work it already executed | `slack-agents/engine/features/us-176-parent-orchestration-evidence.feature`, `slack-agents/engine/tests/parent-orchestration-evidence.test.js` | `tests/harness/US-FW-096.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-097 | Sub-results carry their structured tool work, and an orchestrating parent synthesizes instea… | `slack-agents/engine/features/us-177-subresult-evidence-shape.feature`, `slack-agents/engine/tests/parent-orchestration-live-shape.test.js` | `tests/harness/US-FW-097.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-098 | Failed-only tool work reaches the evidence gate instead of bypassing it | `slack-agents/engine/features/us-178-failed-only-evidence-gate.feature`, `slack-agents/engine/tests/failed-only-evidence-gate.test.js` | `tests/harness/US-FW-098.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-099 | Finalize counts a completed sub-agent's structured tool work as verifiable evidence | `slack-agents/engine/features/us-179-finalize-structured-sub-work.feature`, `slack-agents/engine/tests/finalize-structured-sub-work.test.js` | `tests/harness/US-FW-099.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-100 | A parent with banked sub-work generates synthesis-only, with no tools to re-execute with | `slack-agents/engine/features/us-180-synthesis-only-parent.feature`, `slack-agents/engine/tests/synthesis-only-gwt.test.js`, `slack-agents/engine/tests/synthesis-only-execpm.test.js` | `tests/harness/US-FW-100.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-101 | A research leg needs a source receipt, and text-leg relevance must be concentrated, not diluted | `slack-agents/engine/features/us-181-research-leg-evidence.feature`, `slack-agents/engine/tests/package-research-leg-evidence.test.js` | `tests/harness/US-FW-101.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-102 | Decomposition legs carry tool-backed steps, are evidence-classified on their own text, and n… | `slack-agents/engine/features/us-182-decomposition-leg-contract.feature`, `slack-agents/engine/tests/decomposition-leg-contract.test.js` | `tests/harness/US-FW-102.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-103 | Artifact claims are verified against receipts and disk, and drafting legs are subject-judged… | `slack-agents/engine/features/us-183-artifact-claim-and-drafting-relevance.feature`, `slack-agents/engine/tests/package-artifact-claim-drafting.test.js` | `tests/harness/US-FW-103.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-104 | Content-free drafting artifacts assemble as gaps, and engine-recorded sub-result receipts re… | `slack-agents/engine/features/us-184-content-free-drafting-receipt-propagation.feature`, `slack-agents/engine/tests/package-content-free-receipt-propagation.test.js` | `tests/harness/US-FW-104.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-105 | Failure-narrative legs on invented inputs assemble as gaps | `slack-agents/engine/features/us-185-failure-narrative-leg.feature`, `slack-agents/engine/tests/package-failure-narrative.test.js` | `tests/harness/US-FW-105.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-106 | Email triage and the twice-daily digest | `slack-agents/engine/features/us-186-email-digest.feature`, `slack-agents/engine/tests/email-digest.test.js` | `tests/harness/US-FW-106.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-107 | Email drafting in the owner's voice, drafts only | `slack-agents/engine/features/us-187-email-drafting.feature`, `slack-agents/engine/tests/email-drafting.test.js` | `tests/harness/US-FW-107.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-108 | Calendar management and cross-system sync with a protected-calendar guard | `slack-agents/engine/features/us-188-calendar-sync.feature`, `slack-agents/engine/tests/calendar-sync.test.js` | `tests/harness/US-FW-108.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-109 | Cross-platform direct-message concierge with per-contact standing instructions | `slack-agents/engine/features/us-189-dm-concierge.feature`, `slack-agents/engine/tests/dm-concierge.test.js` | `tests/harness/US-FW-109.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-110 | Social engagement sessions run with study-first discipline, caps, and safety stops | `slack-agents/engine/features/us-190-engagement-session.feature`, `slack-agents/engine/tests/engagement-session.test.js` | `tests/harness/US-FW-110.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-111 | Scheduled dispatch evidence: a scheduled post that did not fire is detected, never silently … | `slack-agents/engine/features/us-191-dispatch-evidence.feature`, `slack-agents/engine/tests/dispatch-evidence.test.js` | `tests/harness/US-FW-111.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-112 | Growth experiment lifecycle: test cells with pass and kill bars and grade dates | `slack-agents/engine/features/us-192-experiment-lifecycle.feature`, `slack-agents/engine/tests/experiment-lifecycle.test.js` | `tests/harness/US-FW-112.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-113 | The job-application engine's queue discipline | `slack-agents/engine/features/us-193-job-application-queue.feature`, `slack-agents/engine/tests/job-application-queue.test.js` | `tests/harness/US-FW-113.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-114 | The finance brake: a mechanical high-water-mark guardrail | `slack-agents/engine/features/us-194-finance-brake.feature`, `slack-agents/engine/tests/finance-brake.test.js` | `tests/harness/US-FW-114.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-115 | Payment-failure and suspension early warning, surfaced the same day | `slack-agents/engine/features/us-195-payment-warning.feature`, `slack-agents/engine/tests/payment-warning.test.js` | `tests/harness/US-FW-115.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-116 | Home automation runs in the home platform, verified after every change | `slack-agents/engine/features/us-196-home-automation.feature`, `slack-agents/engine/tests/home-automation.test.js` | `tests/harness/US-FW-116.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-117 | A camera counts as live only on proof at every hop | `slack-agents/engine/features/us-197-camera-verification.feature`, `slack-agents/engine/tests/camera-verification.test.js` | `tests/harness/US-FW-117.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-118 | Relationship memory carries the provenance of every fact | `slack-agents/engine/features/us-198-relationship-memory.feature`, `slack-agents/engine/tests/relationship-memory.test.js` | `tests/harness/US-FW-118.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-119 | The owed-work ledger: no promise without a mechanism | `slack-agents/engine/features/us-199-owed-work-ledger.feature`, `slack-agents/engine/tests/owed-work-ledger.test.js` | `tests/harness/US-FW-119.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-120 | The prediction register: dated, falsifiable, graded on time | `slack-agents/engine/features/us-200-prediction-register.feature`, `slack-agents/engine/tests/prediction-register.test.js` | `tests/harness/US-FW-120.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-121 | Reporting integrity: counts with composition, claims labeled | `slack-agents/engine/features/us-201-reporting-integrity.feature`, `slack-agents/engine/tests/reporting-integrity.test.js` | `tests/harness/US-FW-121.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-122 | A credential change is done only on a live proof | `slack-agents/engine/features/us-202-credential-proof.feature`, `slack-agents/engine/tests/credential-proof.test.js` | `tests/harness/US-FW-122.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-123 | Capability claims are verified against the deployed artifact, never the docs alone | `slack-agents/engine/features/us-203-artifact-verification.feature`, `slack-agents/engine/tests/artifact-verification.test.js` | `tests/harness/US-FW-123.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-124 | Site operations: daily traverse, health, and a backup that has been restore-tested | `slack-agents/engine/features/us-204-site-operations.feature`, `slack-agents/engine/tests/site-operations.test.js` | `tests/harness/US-FW-124.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-125 | Standing watches: check on schedule, speak only on a trigger | `slack-agents/engine/features/us-205-standing-watch.feature`, `slack-agents/engine/tests/standing-watch.test.js` | `tests/harness/US-FW-125.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-126 | Approved purchasing: buy only inside a pre-approved spec, verified after | `slack-agents/engine/features/us-206-approved-purchasing.feature`, `slack-agents/engine/tests/approved-purchasing.test.js` | `tests/harness/US-FW-126.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-127 | Expert-network and survey applications: apply the same day, answer only from the record | `slack-agents/engine/features/us-207-expert-applications.feature`, `slack-agents/engine/tests/expert-applications.test.js` | `tests/harness/US-FW-127.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-128 | Official-portal relay: read the actual contents, relay what the owner needs | `slack-agents/engine/features/us-208-portal-relay.feature`, `slack-agents/engine/tests/portal-relay.test.js` | `tests/harness/US-FW-128.test-harness.mjs` — RED-by-design | Vikunja 1978 · Card 1978/1971 |
| US-FW-129 | Artifact claims in every written-to-file shape are extracted, and a leg included on a claim … | `slack-agents/engine/features/us-209-artifact-content-judging.feature`, `slack-agents/engine/tests/package-artifact-content-judging.test.js` | `tests/harness/US-FW-129.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-130 | A leg's written artifact is judged at leg completion: plan narration, framing-only, subject-… | `slack-agents/engine/features/us-210-leg-artifact-completion-judging.feature`, `slack-agents/engine/tests/package-leg-artifact-judging.test.js` | `tests/harness/US-FW-130.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-131 | A drafting artifact that only describes what the draft should cover is judged framing-only a… | `slack-agents/engine/features/us-211-descriptive-framing-artifact.feature`, `slack-agents/engine/tests/package-descriptive-framing.test.js` | `tests/harness/US-FW-131.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-132 | A drafting artifact written as first-person diary narration about writing the draft is judge… | `slack-agents/engine/features/us-212-diary-narration-artifact.feature`, `slack-agents/engine/tests/package-diary-narration.test.js` | `tests/harness/US-FW-132.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-133 | A drafting artifact that only describes the draft in the present tense, and a leg whose retu… | `slack-agents/engine/features/us-213-present-tense-framing-and-schema-narration.feature`, `slack-agents/engine/tests/package-framing-schema-narration.test.js` | `tests/harness/US-FW-133.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-134 | A drafting artifact written as a first-person letter recounting the task, and a leg whose re… | `slack-agents/engine/features/us-214-letter-diary-and-claim-only-legs.feature`, `slack-agents/engine/tests/package-letter-diary-claim.test.js` | `tests/harness/US-FW-134.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-135 | A leg that quotes its artifact content inline in its returned text is judged on that quoted … | `slack-agents/engine/features/us-215-inline-quoted-generic-content.feature`, `slack-agents/engine/tests/package-inline-quoted-content.test.js` | `tests/harness/US-FW-135.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-136 | A leg whose returned text is tool-schema narration and framing about producing its deliverab… | `slack-agents/engine/features/us-216-schema-narration-leg-text.feature`, `slack-agents/engine/tests/package-schema-narration-leg-text.test.js` | `tests/harness/US-FW-136.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-137 | A leg that narrates and falsely asserts an unexecuted file write around a framing-only body,… | `slack-agents/engine/features/us-217-planned-write-framing-leg.feature`, `slack-agents/engine/tests/package-planned-write-framing-leg.test.js` | `tests/harness/US-FW-137.test-harness.mjs` — PASS | Vikunja 1971 · Card 1971 |
| US-FW-138 | Release engineering: versioned releases, a changelog, and a contributor on-ramp | — (authored Dec 15, 2026; no artifacts exist yet) | `tests/harness/US-FW-138.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 (authored under rollout card 2285) |
| US-FW-139 | Instance upgrade and rollback: a running instance moves to a new framework version and can c… | — (authored Dec 15, 2026; no module exists yet) | `tests/harness/US-FW-139.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 1971 (authored under rollout card 2285) |
| US-FW-142 | Waitlist capture round trip: a test signup lands in FluentCRM, is read back, and is removed | — (authored Dec 15, 2026; live-verification story, record not yet made) | `tests/harness/US-FW-142.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-143 | Waitlist audience growth to the launch bar on a proven capture path (SP-G1) | — (authored Dec 15, 2026; blocked by US-FW-142) | `tests/harness/US-FW-143.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-144 | Community seeding: three logged weeks of value-first contributions (SP-G2) | — (authored Dec 15, 2026; seeding clock not started) | `tests/harness/US-FW-144.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-145 | Finance MCP server connectivity fix: the capability audit's last red goes green | `slack-agents/engine/tests/hands-servers.test.js` (cited; finance server checks inside it) | `tests/harness/US-FW-145.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-146 | Press one-pager PDF built and deployed next to the press page | — (authored Dec 15, 2026; page live, no PDF exists yet) | `tests/harness/US-FW-146.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-147 | Press one-pager contact-check draft in Jesse's Gmail Drafts | — (authored Dec 15, 2026; no draft created yet) | `tests/harness/US-FW-147.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-148 | Cold-install verification on a clean machine, timed and logged | — (authored Dec 15, 2026; no cold-install record exists) | `tests/harness/US-FW-148.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-149 | README star-ask conflict settled by read-back (gap G4) | — (authored Dec 15, 2026; records conflict, settlement not recorded) | `tests/harness/US-FW-149.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-150 | Sponsors count source and metrics series (gap G2) | — (authored Dec 15, 2026; count still a GAP, series never created) | `tests/harness/US-FW-150.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-151 | Story-registry insertion of the staged entries under their own IDs | `tests/userStoriesRegistry.test.mjs`, `tests/linkageLint.test.mjs` (cited; registry file absent in this tree) | `tests/harness/US-FW-151.test-harness.mjs` — RED-by-design | Vikunja 1971 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-152 | Outreach tracker completion: owner and date on every launch-week row (P2) | — (authored Dec 15, 2026; owners and dates still blank) | `tests/harness/US-FW-152.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-153 | Launch demo video recorded against the passing product, verified claim by claim | — (authored Dec 15, 2026; blocked by Gate 3 by design) | `tests/harness/US-FW-153.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-154 | Product Hunt launch scheduling and assets (00:01 PT, night before) | — (authored Dec 15, 2026; no launch date exists) | `tests/harness/US-FW-154.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-155 | Launch-day calendar block for Jesse (4+ hours, comment duty) | — (authored Dec 15, 2026; Jesse-only checklist item, not placed) | `tests/harness/US-FW-155.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-156 | MCP connectivity suites run from a framework-only checkout | `slack-agents/engine/tests/mcp/*.connectivity.test.js` (cited; all 7 fail on the missing grants file in this tree) | `tests/harness/US-FW-156.test-harness.mjs` — RED-by-design | Vikunja 2105 · Card 2776 (authored under beta-readiness batch card 2776) |
| US-FW-171 | Bot-to-bot live voice-call handoff between crew members, context carried across | — (authored Dec 21, 2026; capability not built, live-verification story) | `tests/harness/US-FW-171.test-harness.mjs` — RED-by-design | Vikunja 3007 · Card 3007 (per-story card, Dec 21, 2026 parity batch; program coverage 1978) |
| US-FW-172 | Agent oversight: crew activity watched against task scope, off-task behaviour flagged and halted | — (authored Dec 21, 2026; capability not built, live-verification story) | `tests/harness/US-FW-172.test-harness.mjs` — RED-by-design | Vikunja 3008 · Card 3008 (per-story card, Dec 21, 2026 parity batch; program coverage 1978) |

## Instance store — spokbot-instance-jesse (3 stories)

The instance store (`spokbot-instance-jesse/stories/`, in its own
private repo) received the same treatment: statement repairs
(the three statements opened "As Jesse", which the standard's
"As a/an/the" form does not accept — now "As an instance
operator (Jesse)"), one portability rewrite and one criteria
bleed fix in US-INST-003 (its Findings bullets were being read
as criteria; the Findings label is now a heading), Tracking
blocks on all three, and a new traceability document
(`docs/requirements-traceability.md` in the instance repo).

| Story | Title | Test file | Tracking |
|---|---|---|---|
| US-INST-001 | Private instance repo holds everything Jesse-specific | `tests/test_instance_repo.py`, `tests/test_content_corpora.py` (instance suite, green) | Vikunja 2285 · Card 2285 |
| US-INST-002 | DM concierge poller: genuine new DMs surface once, Jesse's own never do, and nothing sends | `tests/test_dm_concierge_poll.py` | Vikunja 1988 · Card 1988 (standing duty); rollout 2285 |
| US-INST-003 | Audit outreach automation is versioned, redacted, and tested | `tests/test_audit_outreach.py` | Vikunja 2285 · Card 2285 |

Instance story lint: 3 stories checked, clean. The instance repo
has no configured GitHub remote (verified Dec 15, 2026) — its
GitHub leg is the local private repo until the operator
configures the remote; recorded here as a named gap, not hidden.

## Four-way audit counts (Dec 15, 2026, after this rollout)

Framework store (137 stories):

- Story exists and lints clean: **137 / 137** (was 0 / 135 fully
  clean at rollout start: all 135 lacked Tracking, 111 lacked a
  resolvable Tests citation, 35 had criteria-section defects,
  7 had portability defects, 1 had a statement defect).
- Acceptance criteria in Given/When/Then form: **137 / 137
  (100%)**.
- Every cited test file exists: **137 / 137**.
- Harnesses: 123 per-story harnesses — **82 PASS, 41
  RED-by-design** (23 parity stories US-FW-106…128 whose modules
  are unbuilt; the Bridge/Postiz/Vikunja tool family
  US-FW-044…049 and per-role-model family US-FW-057…068 whose
  pinned planned modules never landed under their pinned names;
  US-FW-094, US-FW-095; and the two stories authored in this
  rollout, US-FW-138/139). The remaining 14 stories cite
  framework suites directly; the framework suite itself runs
  **99 tests: 98 pass, 0 fail, 1 skipped** (the skip is the
  live-Ollama probe, skipped by design when no Ollama endpoint
  is configured).
- Traceability cites every story: the traceability document's
  Sections A/B plus this map's per-story table; the registry
  fixture now carries all 92 post-step-C BDD features
  (transformation 5), and the linkage lint reports **0 unlinked
  features, 0 unlinked tests, 0 dangling references** over 282
  test files and 116 feature files.
- Vikunja leg: program-level for all 137 (cards 1971 / 2105 /
  1978, verified live Dec 15, 2026). Per-story tasks: none
  exist; none invented.
- Captain's Log leg: program-level for all 137 (same cards,
  project 45); this rollout is card 2285.

Instance store (3 stories): 3 / 3 lint clean, 3 / 3 cited test
files exist, 3 / 3 tracked (program-level, cards 1988 / 2285).
The instance suite passes under its documented runner
(`python3 -m unittest discover -s tests`: 50 tests, OK).
`check_project.py` on the instance root reports its pytest leg
as 0 passed / 0 failed because pytest is not installed on this
machine and the system Python is externally managed (PEP 668)
— an environment gap in the gate runner, not a project defect;
the framework gate, this rollout's canonical store, passes in
full.

## Named gaps this rollout could not close

1. **41 RED-by-design harnesses** (listed by family above).
   These are unbuilt behavior, not record defects: the parity
   modules (US-FW-106…128), the pinned planned modules of the
   tool and per-role-model families, model training
   (US-FW-094), the identifier-compat module (US-FW-095), and
   the release/upgrade artifacts (US-FW-138/139). Each harness
   names the exact missing file or symbol; closing them is
   build work under the Gate program, not paperwork.
2. **US-FW-065's reference implementation is external.** The
   story pins `posting-slots/slots.py` in the income-growth
   goal's tree as its reference; that file is not in this repo,
   so one harness check stays red while the in-repo symbol
   checks pass. Recorded rather than rewritten — the pin is the
   story's own contract.
3. **US-128 (registry) / US-FW-048 has no in-tree TDD suite.**
   Its acceptance suite is the Postiz tree's LinkedIn provider
   spec. The fixture records it BDD-only (115 of 118 registry
   stories carry both; US-120/US-121 remain untested by the
   step-B absence findings).
4. **Production registry sync.** Fixture transformations 1–5
   (including the 94 entries added here) land in the production
   engine registry only at its first post-cutover edit, per the
   fixture generator's standing note. The fixture is the
   framework-copy record; the server-side registry is untouched
   by this rollout.
5. **GitHub push** — see below.
6. **Instance repo remote.** No remote is configured for the
   private instance repo; its stories are local-only until the
   operator configures one.

## GitHub leg and build state

- Repo of record: **https://github.com/jessestay/spokbot**
  (proven by the public mirror's configured origin and the
  instance repo's own commit record of the Nov 19, 2026 rename).
  The framework tree had **no configured remote** at rollout
  start; `origin` has been added pointing at the repo of
  record and this rollout committed locally. Push state is
  recorded in the rollout's ledger entry: this machine's known
  SSH egress limitation applies, and an HTTPS push without
  stored credentials cannot authenticate — the commit is the
  durable record until a push route is run from a session with
  GitHub credentials.
- Build remainder (the program this backlog serves): **Gate 3**
  (card 1971, open) — the Dec 14, 2026 fix is verified; a fresh
  scored re-run, passing twice consecutively, is still owed
  before launch posts move. **Gate 4** (card 2105, open) —
  promotion call and the 25 staged launch-content drafts. The
  41 RED-by-design harnesses are the backlog those gates draw
  from; nothing in this map claims them built.

## Security sweep — Dec 22, 2026 (US-FW-176…188, registry US-231…243)

Jesse's order (Dec 22, 2026, 01:54 MST): a guardrail against guardrail
bypasses "and any other hack that bypasses guardrails," with user
stories for every vulnerability or risk found. Thirteen stories, each
with its BDD feature, its jest suite written tests-first, its
criterion-evidence harness, and its four-way record (Vikunja task +
Captain's Log card share one ID per story: 3073–3085). The full audit
narrative lives in each story's Context; the table below is the index.

| Story | Risk class | Verdict going in |
| --- | --- | --- |
| US-FW-176 | Guardrail authorization boundary (head item) | GAP — no authorization layer existed |
| US-FW-177 | Embedded-instruction detection/enforcement | PARTIAL — US-FW-070/US-FW-122 detection only, never wired |
| US-FW-178 | Slack intake identity | GAP — header text is forgeable, no identity check |
| US-FW-179 | Cross-agent authority attenuation | GAP — delegation carries no authority record |
| US-FW-180 | High-impact tool confinement | PARTIAL — US-DS-47/US-FW-122 cover narrow slices only |
| US-FW-181 | Secret redaction at boundaries | GAP — redaction lived only in prose rules |
| US-FW-182 | MCP server admission / supply chain | GAP — grants listing was the only admission |
| US-FW-183 | Egress classification | GAP — sends unclassified; bans lived in prose |
| US-FW-184 | Model-route data boundary | GAP — fallback could cross local→cloud silently |
| US-FW-185 | Memory write provenance | GAP — memory writes carried no provenance |
| US-FW-186 | Runaway / autonomy bounds | PARTIAL — US-FW-170/US-FW-174 per-leg only |
| US-FW-187 | Config / grants integrity | GAP — nothing detected permission edits |
| US-FW-188 | Directive intake / local-state integrity | GAP — intake records unsigned, perms unchecked |

Covered without new stories (cited, not duplicated): US-FW-070
(detection), US-FW-122 (credential proofs), US-FW-140/141/160–164
(payload budgets), US-FW-165 (staging isolation), US-FW-170
(deadlines), US-FW-173 (shadow live testing — the adversarial cycles
this sweep's classes feed), US-FW-174/175 (payload ceilings),
US-DS-47 (Worf verified fill), US-DS-33…38 (credential delegation).

Known remainders from this sweep:

1. **Tests are RED by design.** Every new jest suite requires a module
   that does not exist yet, and every harness fails on its missing
   module or wiring check (spot-verified for US-FW-176 and US-FW-177).
   Implementation is picked up story by story; nothing in this sweep
   changed production code.
2. **Registry sync.** The production engine registry and
   `tests/story-registry.json` gain US-231…243 at the registry
   generator's next run, per the fixture's standing note (same state
   as the US-FW-171/172 batch).
3. **GitHub push.** The sweep is committed locally; push is blocked
   from this machine (no stored GitHub credentials / SSH egress
   limitation), the same known block recorded for earlier batches.

## Worf build — Dec 23, 2026 (US-FW-205…213)

Jesse's direction (Dec 23, 2026, 20:40 MST): "That should be a build
that is part of Spokbot and fully tested. All private data in Spokbot
should go through worf first before deciding what to do with it." A
routing audit the same evening had proved Worf did not exist as an
executing agent: the directive poller routed to eleven roster agents
and Worf was not among them, the Oracle-host steward service only
scans and reports, and the desktop steward acts only when invoked.
Phase 1 was built in the Dec 23 run; phases 2+ and the second
guardrail are filed with RED-by-design harnesses.

| Story | Scope | State |
| --- | --- | --- |
| US-FW-205 | Worf as a roster agent (routing, registry, poller, remit) | BUILT — jest suite green; live poller-path proof executed |
| US-FW-206 | The private-data gate (policy engine, MCP hand, sealed audit) | BUILT — core + server suites green (28 tests with US-FW-208) |
| US-FW-207 | Fail-closed gate client + postiz-local proof wiring | BUILT — client suites + wiring suite green; postiz suites unregressed |
| US-FW-208 | Guardrail: requester identity at the gate | BUILT (phase-1 mitigations) — identity suite green; verified identity scoped, not built |
| US-FW-209 | Guardrail: gate bypass / coverage lint + audit reconciliation | FILED — harness RED by design (Vikunja 3230, card 3239) |
| US-FW-210 | Phase 2: gate coverage for every agent and data class | FILED — harness RED by design (Vikunja 3231, card 3240) |
| US-FW-211 | Phase 2: Federation sharing decisions through Worf | FILED — harness RED by design (Vikunja 3232, card 3241) |
| US-FW-212 | Phase 2: one Worf — crew gate and desktop steward share one policy core | FILED — harness RED by design (Vikunja 3233, card 3242) |
| US-FW-213 | Phase 2: retention and erasure decisions through the gate | FILED — harness RED by design (Vikunja 3234, card 3243) |

Four-way records for the built stories: Vikunja tasks 3226–3229 and
Captain's Log cards 3235–3238 (project 2 / project 45). Tests were
written first and run RED before implementation (module-missing
failures across all suites; the wiring suite failed AC7–AC9 while its
AC10 regression pin on the pre-existing role gate passed), then GREEN
after: 28 gate tests, 5 client tests, 28 postiz-local tests across
its three suites, 16 jest tests for the agent and crew client, 110
regression tests in the surrounding suites, and the root probe
(`tests/worfGateProbe.test.mjs`, 4 tests).

Known remainders from this build:

1. **Grants registration.** `worf-gate` is not yet registered in
   `hands/grants.example.json` — that file is mid-reformat in another
   workstream's uncommitted change, and the gate client spawns the
   gate by path, so nothing in phase 1 depends on the registry. The
   entry (server registration + grant to all roles) is recorded in
   US-FW-207's scope guard so it lands with or after the reformat.
2. **Coverage is one flow, honestly.** Only postiz-local's credential
   use and Worf's own remit route through the gate. US-FW-209/210
   close the rest; no report may claim broader coverage until they
   land (US-FW-209 criterion 5).
3. **GitHub push.** Committed locally on main; push is blocked from
   this machine (the standing GitHub-auth block), the same as every
   Dec 23 batch.
