# US-FW-093 — Spokbot supports the Claude Skills standard on a per-role basis

**Story:** As a Spokbot operator, I want every role to carry its own
expertise as skills files in the Claude Skills standard format — one
folder per skill, a `SKILL.md` with `name` + `description`
frontmatter and the expertise in the body — stored in a `skills/`
directory inside the role's own component home, so that a role's
knowledge is versioned with the role, loads the same way Claude
skills load anywhere, and can be reviewed, tested, and extended
per role instead of living in one global pile.

**Difficulty:** 5 points.

**Tests:** `steward/tests/worf-posture-tests.ps1` (the first
implementation's structural assertions: every skill folder named in
the manifest exists, every `SKILL.md` parses with `name` +
`description` frontmatter, and the manifest index matches the
folders on disk) — the framework-level lint that will generalize
this check to any role is future work, named in the background.

**Background:** Jesse's direction (Dec 8, 2026, 23:07 MST): "As a
spokbot role, I think that means that spokbot should support Claude
skills standard, but on a per-role basis. So Worf will have its own
skills files that define its expertise and knowledge." Until now,
roles were agent modules (`slack-agents/agents/*.js`) plus shared
doctrine, and the Claude skills library lived outside the repo in
the operator's workspace — a role's expertise had no home of its
own in the framework. The convention this story establishes:

- A role's skills live at `<role-home>/skills/<skill-name>/SKILL.md`,
  where `<role-home>` is the directory that already holds the role's
  code and stories (for Worf: `steward/`; for a slack-agents role,
  its own component directory when it grows one).
- Each skill follows the Claude Skills standard: folder per skill,
  `SKILL.md` with YAML frontmatter (`name`, `description`), the
  expertise in the body, optional supporting files beside it.
- A skill either **carries** its expertise in full (role-authored
  knowledge with no other canonical home) or **references** a
  canonical skill maintained elsewhere (e.g. the operator's skills
  library), stating the duty it gives the role and the canonical
  path — reference bindings never fork the canonical body, so the
  maintained copy cannot drift from the role's copy.
- Each role keeps an index of its skills (for Worf:
  `steward/security/SKILLS-MANIFEST.md`) listing every bound skill,
  the duty it confers, and whether it is carried or referenced.

Worf's security skills (US-DS-24) are the first implementation:
nineteen library security skills bound by reference, three skills
authored for Worf itself, all indexed in its manifest. Other roles
adopt the same location and format when they gain skills of their
own; no role is required to migrate existing doctrine for this
story to be true.

**Acceptance criteria:**

1. Given the spokbot repo, When a role carries skills, Then they
   live at `<role-home>/skills/<skill-name>/SKILL.md` in the Claude
   Skills standard format (`name` + `description` frontmatter,
   expertise in the body) — never as a bare list with no files.
2. Given a bound skill whose canonical expertise is maintained
   outside the role, When the role's skill file is read, Then it
   states the duty the skill confers on the role and points at the
   canonical source, and it does not fork the canonical body.
3. Given knowledge that belongs to the role alone, When it is
   written down, Then it is carried in full as the role's own
   `SKILL.md`.
4. Given a role with bound skills, When its index is read, Then
   every skill folder on disk appears in the index and every index
   entry names a folder that exists.
5. Given Worf as the first implementation, When its skills are
   enumerated, Then the security skills bound under US-DS-24 are
   present in `steward/skills/`, indexed in
   `steward/security/SKILLS-MANIFEST.md`, and the structural
   assertions in `steward/tests/worf-posture-tests.ps1` pass.
