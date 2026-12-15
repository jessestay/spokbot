# US-FW-095 — Retire the MACF name from functional identifiers, by migration

**Story:** As a Spokbot operator, I want every functional
identifier that still carries the retired MACF name — environment
variables, model aliases, service units, MCP server names, file
paths, the OS user, session prefixes, and the Vikunja project —
renamed to its Spokbot form through a staged migration with a
dual-name transition window, so that the rename Jesse ordered on
Dec 9, 2026 reaches the machinery as well as the prose, without
breaking a running system whose parts resolve those identifiers
across processes, machines, and stored state.

**Difficulty:** 13 points.

**Tests:** `slack-agents/engine/features/us-175-rename-migration.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-095.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-095.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/rename-migration.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
migration lands. The contract the tests pin:

- A compatibility module, `slack-agents/utils/identifierCompat.js`,
  is the single seam through which renamed identifiers resolve
  during the transition: `resolveEnv(name, env)` reads the
  `SPOKBOT_`-prefixed variable first and falls back to the legacy
  `MACF_` name; `resolveAlias(name)` maps a `spokbot-*` model
  alias to the gateway's registered `macf-*` alias until the
  gateway config itself is renamed, and passes any other name
  through unchanged. Nothing outside the module hardcodes which
  generation of a name is live.
- An inventory guard walks the tree (excluding `node_modules`
  and `.git`) and fails on any `MACF`/`macf` occurrence that is
  neither a classified Class B identifier (the classes in the
  inventory below) nor a recorded historical exception (a dated
  log, a verbatim quote, a recorded payload fixture, or
  self-generated test data). The guard is what keeps Class A
  (US-FW-095's companion sweep, Dec 9, 2026) from regressing
  while Class B waits for its migration window.
- The migration itself is staged per class, in the order the
  acceptance criteria give: dual-name resolution ships first,
  then each class renames behind it, then the fallback is
  removed in a final, separately verified step. No class renames
  by find-and-replace alone; every class names what depends on
  it and how the rename is verified at the source.

**Background:** Jesse's direction (Dec 9, 2026, 08:18 MST):
"MACF should no longer be used and be replaced by SpokBot
everywhere." The product name is Spokbot (the established
product spelling, used throughout the repo since the Nov 2026
repo rename). The Dec 9 sweep completed Class A — every
reader-facing mention: the README's opening line (before:
"Spokbot (formerly the Multi-Agent Communications Framework,
MACF) is a 24/7 AI executive team…"; after: "Spokbot is a 24/7
AI executive team…"), the definition spec (renamed
`MACF-DEFINITION-AND-VERIFICATION-SPEC.md` →
`SPOKBOT-DEFINITION-AND-VERIFICATION-SPEC.md`, title and body
corrected, every link updated), all root and folder docs, story
prose, persona and agent display text, code comments and
display strings that present the product name, and the test
labels and fixtures that asserted those strings. No "formerly
MACF" framing remains anywhere public.

What remains is Class B: identifiers other code resolves.
Renaming them is a migration, not an edit — a blind find-replace
would strand the live engine (its state dir, receipts, and
breaker state resolve through `MACF_*` variables), the gateway
(clients request `macf-*` aliases by name), the supervision
layer (systemd units and their stamp files), and stored state
(session ids already written with the `macf:` prefix). This
story is the migration plan and its acceptance bar; the rename
executes class by class under it.

**Class B inventory (counted Dec 9, 2026, after the Class A
sweep; ~678 uppercase `MACF` and ~794 lowercase `macf`
occurrences remain, all in these classes):**

1. **Environment variables — 61 distinct `MACF_*` names, 576
   occurrences.** `MACF_STATE_DIR`, `MACF_RECEIPTS_FILE`,
   `MACF_TOOL_AUDIT_GAP_FILE`, `MACF_GAPS_PATH`,
   `MACF_BREAKER_STATE_PATH`, `MACF_ROLE` / `MACF_ROLE_TOKEN` /
   `MACF_<ROLE>_ROLE_TOKEN`, `MACF_ENGINE_INTAKE`,
   `MACF_MCP_DISCOVERY_CACHE`, and ~50 more across
   `slack-agents/`, `hands/`, `supervision/`, and the root
   `tests/`. Depends on: every engine process, the hands
   servers' role-token checks, server `.env` files, and the
   supervision checks. Rename shape: `SPOKBOT_*`, dual-read
   through `identifierCompat.resolveEnv` until every deployment's
   environment is rewritten.
2. **Model aliases — 17 distinct `macf-*` names** in
   `gateway/litellm_config.yaml` and
   `slack-agents/config/models*.yaml`: `macf-smart-paid`,
   `macf-smart-free`, `macf-smart`, `macf-smart-or`,
   `macf-smart-paid-fb`, `macf-local`, `macf-local-smart`,
   `macf-local-srv`, `macf-local-srv-llama`, `macf-local-desk`,
   `macf-cheap`, `macf-mid`, `macf-best`, `macf-best-direct`,
   `macf-classify`, `macf-frontier-or`, `macf-muse`. Depends
   on: the LiteLLM gateway's registered model list and every
   caller that requests an alias by name (model router, canary,
   role configs). Rename shape: register `spokbot-*` alongside,
   map through `identifierCompat.resolveAlias`, retire `macf-*`
   only after callers read back on the new names.
3. **systemd units and supervision names — 19 distinct.**
   Services `macf-engine`, `macf-vikunja`, `macf-gateway`,
   `macf-n8n`; the 15 `macf-sup-*` supervision timers/services
   (standup, demo-check, delivery-learner, autonomous-driver,
   improvement-loop, sprint-planning, sprint-review,
   release-planning, resilience-watch, task69-watch,
   directive-watch, liveness, quality-trends, token-health,
   nightly-backup); plus `macf-linkedin-mcp.service` under
   `hands/servers/linkedin/`. Depends on: the Oracle server's
   systemd state, the supervision stamp files, and the CEO
   heartbeat that lists `macf-sup-*` timers by pattern. Rename
   shape: install `spokbot-*` units alongside, move the stamps,
   disable the old units in the same window, verify by
   `systemctl is-active` on the new names.
4. **MCP server names in grants — 5:** `macf-finance`,
   `macf-ops`, `macf-outreach`, `macf-engine-watchdog`,
   `macf-self-healer` (in `hands/grants*.json` and role grant
   lists). Depends on: `hands/grants.json` on the desktop and
   VM, the MCP client registry, and every role grant that names
   them. Rename shape: register the `spokbot-*` server names,
   dual-grant during transition, verify one live tool call per
   server under its new name.
5. **File and directory paths — the `macf` tree.** In-repo
   references: the operator-workspace `macf` tree (28), `<server-home>/workspace/macf`
   (13), `/home/<service-account>` (8), `/workspace/macf` (4), plus
   `engine-home`, `team-skills/`, `supervision/`, and
   `engine-watchdog.sh` beneath them. Depends on: the live
   server layout, `grants.json`'s absolute server paths, the
   watchdog, and US-FW-002's no-hardcoded-paths work. Rename
   shape: this is the heaviest class — a tree move with a
   compatibility symlink left behind until every resolver reads
   back on the new path.
6. **The OS user `macf`** (24 references, all in
   `slack-agents/engine/HATCHET.md`): the Hatchet-mode engine
   runs as this user; its home holds `.hatchet-embedded`.
   Depends on: `runuser -u macf` invocations and file ownership
   across the engine tree. Rename shape: create the `spokbot`
   user, migrate ownership, switch the invocations, remove the
   old user last.
7. **Protocol and stored-state tokens.** `MACF-CONTRACT`
   markers (47 occurrences) that the directive parser keys on
   in task descriptions — renaming them orphans every open
   task written with the old marker; the parser must accept
   both, permanently or until the open-task backlog drains.
   Session-id prefix `macf:` (23 occurrences, e.g.
   `macf:ceo:seed:…`) already persisted in stored sessions —
   new sessions may mint `spokbot:` only once readers accept
   both prefixes.
8. **The Vikunja project named MACF (project 2)** and the
   schedule job titles "MACF engine watchdog" / "MACF
   self-healer" in `slack-agents/engine/schedules.json`.
   Depends on: `PROJECTS = [2, 16]` references and comments
   across the engine, and the schedule manifest's title
   matching. Rename shape: rename in Vikunja's UI/API and in
   the manifest in one step; the numeric id does not change.
9. **Names outside this repo** (recorded so the migration is
   complete, renamed in their own homes): the server hostname
   `macf-server`; the Slack workspace display name; the Muse
   goal slugs `macf-public-launch-and-llm-agnostic-configurability`
   and `macf-24-7-work-engine-operation`; the `spokbot-staging`
   tree's legacy `macf` paths on the server.

**Recorded historical exceptions (never renamed):** verbatim
quotes of Jesse's words in comments (`engine/sprintDemo.js`,
`engine/ticket-triage.js` and their tests); the recorded
directive payload fixture (`tests/fixtures/directive-payload.json`),
which embeds the operating model as it read when the payload was
captured; the generated unit inventory (`supervision/UNITS.txt`,
installed 2026-10-21); self-generated test data
(`kernel-p2-tools.test.js`'s "MACF PDF TOOL TEST" string, written
and read back by the same test); dated receipts and logs. The
inventory guard allowlists these by file and pattern.

**Acceptance criteria:**

1. Given the pre-migration tree, When the inventory guard runs,
   Then every `MACF`/`macf` occurrence in the tree is either a
   classified Class B identifier from the inventory above or a
   recorded historical exception, and any unclassified
   occurrence fails the guard by file and line.
2. Given a deployment whose environment sets only the legacy
   `MACF_STATE_DIR`, When the engine resolves its state dir
   through the compatibility module, Then it resolves to the
   legacy value; and given both `SPOKBOT_STATE_DIR` and
   `MACF_STATE_DIR` set, Then the `SPOKBOT_` value wins.
3. Given a caller requesting the alias `spokbot-smart-paid`
   before the gateway config is renamed, When the request is
   routed through the compatibility module, Then it resolves to
   the registered `macf-smart-paid` alias; and given any name
   outside the alias map, Then it passes through unchanged.
4. Given the environment-variable class migration step, When
   every deployment's environment is rewritten to `SPOKBOT_*`
   names and the engine is restarted, Then the engine, hands
   servers, and supervision checks all read back healthy with
   the fallback unexercised, and only then is the `MACF_`
   fallback removed.
5. Given the service-unit class migration step, When the
   `spokbot-*` units are installed and the `macf-*` units
   disabled in the same window, Then `systemctl is-active`
   reads active for every new unit, the supervision stamps are
   fresh under the new names, and the CEO heartbeat lists 15
   enabled `spokbot-sup-*` timers.
6. Given the grants class migration step, When each MCP server
   is registered under its `spokbot-*` name, Then one live tool
   call per server verifies under the new name before the
   `macf-*` registration is removed.
7. Given open Vikunja tasks whose descriptions carry the
   `MACF-CONTRACT` marker, When the directive parser runs after
   the migration, Then it parses both `MACF-CONTRACT` and
   `SPOKBOT-CONTRACT` markers, and no open task is orphaned by
   the rename.
8. Given the path class migration step, When the tree lives at
   its Spokbot path, Then every resolver (grants, watchdog,
   supervision, engine) reads back on the new path, and the
   compatibility symlink to the old path is removed only after
   a full supervision cycle passes with no old-path reads.
9. Given all classes migrated, When the inventory guard runs
   with the Class B allowlist emptied, Then the only remaining
   `MACF`/`macf` occurrences in the tree are the recorded
   historical exceptions.

## Tracking

- GitHub: `stories/US-FW-095-macf-identifier-rename-migration.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
