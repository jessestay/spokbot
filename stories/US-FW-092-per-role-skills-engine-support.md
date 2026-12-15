# US-FW-092 — The engine loads any role's own skills (Claude Skills standard, per role)

**Story:** As a Spokbot role, I want the engine to discover, validate,
and load my own skills from my role home — one folder per skill, a
`SKILL.md` in the Claude Skills standard format — and to expose them
to my context assembly the same way recalled memory is exposed, so
that my expertise is defined by files I own, loads identically for
every role, and never leaks into another role's context.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-172-role-skills.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-092.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-092.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/role-skills-loader.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands in `slack-agents/utils/roleSkills.js`. The
contract the tests pin:

- The loader is `utils/roleSkills.js`, shaped after
  `utils/memoryInjection.js` (the engine's existing knowledge-to-
  context path): `discoverRoleSkills` / `loadRoleSkills` return the
  parsed skills plus named errors; `buildSkillsContext` formats
  them as one delimited block; `appendSkillsContext` appends that
  block to a generation context exactly as `appendMemoryContext`
  appends the memory block. Per-agent wiring of the append call is
  the live cutover and is NOT part of this story (see Background).
- Location convention (adopted from the US-DS-24 / Worf framework
  draft, see Background): a role's skills live at
  `<role-home>/skills/<skill-name>/SKILL.md`. `resolveRoleHome`
  resolves a role's home in this order: an explicit `homes` map;
  a repo-root component directory (the alias `worf` → `steward`,
  else a directory named for the role); a slack-agents role's own
  component directory at `slack-agents/roles/<role-id>`. No home
  resolves to `null`, never to another role's directory.
- Frontmatter parsing uses `js-yaml` (the parser `utils/modelRouter.js`
  already uses), in two stages. Stage one is strict YAML. Stage two,
  only when strict parsing throws, is a documented plain-scalar
  recovery: `name` and `description` are read as everything after
  the first colon on their lines (folded continuations joined),
  and the recovery refuses values that open a YAML structure
  (`[`, `{`, `|`, `>`, `&`, `*`, `!`). The recovery exists because
  the first implementation's authored files (US-DS-24) write
  descriptions as plain scalars containing bare colons — the same
  shape the steward's own PowerShell tooling already reads — so a
  strict-only loader would reject the entire first role. The
  canonical library quotes its descriptions and parses at stage
  one; the standing recommendation to the Worf build is to quote
  its descriptions too, so its files are strict-clean. A skill is
  valid only with a frontmatter block whose `name` and
  `description` are non-empty strings under either stage. Every
  other shape is a named error on that file —
  `missing-frontmatter`, `invalid-frontmatter`, `missing-name`,
  `missing-description`, `missing-skill-file` (a folder under
  `skills/` with no `SKILL.md`) — collected in the result's
  `errors`, with the malformed skill excluded from the skill list.
  Nothing is silently skipped. A frontmatter `name` that differs
  from its folder name is a named warning (`name-mismatch`), not
  an error.
- Context assembly includes whole skills only, under a character
  cap (default 16000): a skill that would cross the cap is named
  in `deferred`, never truncated mid-skill and never dropped
  silently.

**Background:** Jesse's direction (Dec 8, 2026, 23:07 MST):
"Spokbot should support Claude skills standard, but on a per-role
basis. So Worf will have its own skills files that define its
expertise and knowledge." At 23:09 he extended it: the framework
must carry the stories, tests, and code to support this for ALL
roles, not just Worf.

The convention half of this direction is being written concurrently
by the Worf security build (US-DS-24): Worf's security skills are
authored as `steward/skills/<skill-name>/SKILL.md`, indexed by
`steward/security/SKILLS-MANIFEST.md`, with a framework story draft
in that build's scratch tree. Two alignment notes this story
records rather than silently absorbs:

1. That draft names itself "US-FW-036", but US-FW-036 is already
   taken in this tree (`US-FW-036-directive-path-context-and-budgets`).
   The draft's number must change before it lands in `stories/`;
   this story (US-FW-092) is the engine-support half and does not
   renumber the other build's file mid-flight. Named follow-up:
   renumber the Worf build's framework draft on landing so the
   `stories/` sequence stays unique.
2. This story ADOPTS that draft's location convention unchanged
   (`<role-home>/skills/<skill-name>/SKILL.md`, role home = the
   directory that already holds the role's code and stories), so
   Worf's files conform as written — no migration needed. For
   slack-agents roles, which today are modules in `agents/` with
   no component directory of their own, the role home is
   `slack-agents/roles/<role-id>` when the role grows one.

What exists today: roles are agent modules (`slack-agents/agents/*.js`)
with doctrine inline, plus the memory-injection path
(`utils/memoryInjection.js`) that formats recalled facts as a
delimited block and appends it per agent. No engine code reads
`SKILL.md` files for any role. This story adds the loader and the
context-assembly surface only. It does NOT wire the append call
into any live agent and does NOT touch the Gate 3 package path:
Gate 3 is mid-cycle (R-CEO-2 re-runs pending), and per-agent
wiring is a separate cutover story once this loader verifies in
staging — the same staging discipline as US-FW-089…091.

**Acceptance criteria:**

1. Given a role home containing `skills/<skill-name>/SKILL.md`
   files whose frontmatter carries non-empty string `name` and
   `description` fields, When the loader discovers that role's
   skills, Then it returns one parsed skill per folder with its
   name, description, body, and source path, and an empty error
   list.
2. Given a role home whose `skills/` tree contains a `SKILL.md`
   with no frontmatter block, one whose frontmatter is not valid
   YAML or not a mapping, one missing `name`, one missing
   `description`, and one folder with no `SKILL.md` at all, When
   the loader discovers that role's skills, Then each defective
   file is reported in the result's errors with its named kind
   (`missing-frontmatter`, `invalid-frontmatter`, `missing-name`,
   `missing-description`, `missing-skill-file`), each defective
   skill is excluded from the returned skills, and any valid skill
   alongside them is still returned.
3. Given a role with no resolvable home, or a home with no
   `skills/` directory, When its skills are loaded, Then the
   result is an empty skill list with no errors — the role runs
   exactly as it does today — and appending its skills context to
   a generation context returns the context unchanged.
4. Given a role with valid skills, When its skills context is
   built, Then the result is one delimited block naming the role
   and containing each included skill's name, description, and
   body, and appending it to a context yields the context plus
   that block.
5. Given two roles with distinct skills, When each role's skills
   context is built, Then neither role's block contains the other
   role's skill names or body text — skills are per-role and never
   leak across roles.
6. Given the role id `worf`, When its home is resolved with no
   explicit map, Then resolution finds the `steward` component
   directory (the registered alias), and given a slack-agents role
   id with a `roles/<role-id>` component directory, Then
   resolution finds that directory, and given an explicit `homes`
   map entry for a role, Then it wins over both.
7. Given Worf's real skills as authored under US-DS-24 (in the
   repo at `steward/skills/` once landed, or in the Worf security
   build's tree while that build is in flight), When they are
   loaded through the same production loader path as any other
   role, Then every skill parses with zero errors. (If no Worf
   skills exist at test time, a Worf-shaped fixture — the same
   folder/frontmatter shape — stands in and the same assertions
   run against it.)
8. Given more valid skills than fit the context character cap,
   When the skills context is built, Then only whole skills are
   included, no included skill is truncated, and every skill left
   out is named in the result's `deferred` list.

## Tracking

- GitHub: `stories/US-FW-092-per-role-skills-engine-support.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
