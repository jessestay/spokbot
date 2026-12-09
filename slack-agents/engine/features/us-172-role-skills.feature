Feature: US-172 — The engine loads any role's own skills, per role
  US-FW-092: Spokbot supports the Claude Skills standard on a
  per-role basis (Jesse, Dec 8, 2026, 23:07 + 23:09 MST). A role's
  expertise lives at <role-home>/skills/<skill-name>/SKILL.md; the
  engine loader in utils/roleSkills.js discovers, validates, and
  formats those skills for the role's own context assembly, the
  same way utils/memoryInjection.js formats recalled memory.
  (Acceptance suite: engine/tests/role-skills-loader.test.js)

  Scenario: A role's valid skills are discovered and parsed
    Given a role home with skills whose SKILL.md files carry name and description frontmatter
    When the loader discovers that role's skills
    Then it returns one parsed skill per folder with name, description, body, and source path
    And the error list is empty

  Scenario: Every malformed shape is a named error, never a silent skip
    Given a skills tree containing a SKILL.md with no frontmatter block
    And one whose frontmatter is not valid YAML
    And one missing its name field
    And one missing its description field
    And one folder with no SKILL.md at all
    When the loader discovers that role's skills
    Then each defective file is reported with its named error kind
    And each defective skill is excluded from the returned skills
    And a valid skill alongside them is still returned

  Scenario: A skill-less role runs exactly as today
    Given a role with no resolvable home, or a home with no skills directory
    When its skills are loaded
    Then the result is an empty skill list with no errors
    And appending its skills context returns the generation context unchanged

  Scenario: Skills context is one delimited block for the role
    Given a role with valid skills
    When its skills context is built
    Then the block names the role and contains each included skill's name, description, and body
    And appending it to a context yields the context plus that block

  Scenario: Skills never leak across roles
    Given two roles with distinct skills
    When each role's skills context is built
    Then neither block contains the other role's skill names or body text

  Scenario: Role homes resolve by convention, explicit map first
    Given the role id worf and no explicit homes map
    When its home is resolved
    Then the steward component directory is found through the registered alias
    And given a slack-agents role with a roles/<role-id> directory, that directory is found
    And given an explicit homes map entry, it wins over both conventions

  Scenario: Worf's real skills load through the production path
    Given Worf's skills as authored under US-DS-24, or a Worf-shaped fixture if none exist yet
    When they are loaded through the same loader as any other role
    Then every skill parses with zero errors

  Scenario: The context cap defers whole skills by name
    Given more valid skills than fit the context character cap
    When the skills context is built
    Then only whole skills are included and none is truncated
    And every skill left out is named in the deferred list
