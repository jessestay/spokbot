Feature: US-175 — Retire the MACF name from functional identifiers, by migration
  US-FW-095 (Jesse, Dec 9, 2026): the product is Spokbot, and the
  reader-facing sweep (Class A) is done. What remains is Class B —
  identifiers other code resolves: MACF_* environment variables,
  macf-* model aliases, macf-* service units and MCP server
  names, the macf tree paths, the macf OS user, the MACF-CONTRACT
  protocol marker, the macf: session prefix, and the Vikunja
  project named MACF. They rename through a staged migration
  behind slack-agents/utils/identifierCompat.js, never by
  find-and-replace. An inventory guard keeps every remaining
  occurrence classified. (Acceptance suite:
  engine/tests/rename-migration.test.js)

  Scenario: The inventory guard classifies every remaining occurrence
    Given the tree after the Class A sweep
    When the inventory guard walks the tree
    Then every MACF or macf occurrence is a classified Class B identifier or a recorded historical exception
    And an unclassified occurrence fails the guard by file and line

  Scenario: Environment resolution prefers the Spokbot name and falls back to the legacy name
    Given an environment that sets only MACF_STATE_DIR
    When the state dir is resolved through the compatibility module
    Then the legacy value is resolved
    And given an environment that sets both SPOKBOT_STATE_DIR and MACF_STATE_DIR
    Then the SPOKBOT_ value wins

  Scenario: Alias resolution maps the new name to the registered gateway alias
    Given a caller requesting spokbot-smart-paid before the gateway config is renamed
    When the request is routed through the compatibility module
    Then it resolves to the registered macf-smart-paid alias
    And a name outside the alias map passes through unchanged

  Scenario: The contract parser accepts both marker generations
    Given open Vikunja tasks whose descriptions carry the MACF-CONTRACT marker
    When the directive parser runs after the migration
    Then it parses both MACF-CONTRACT and SPOKBOT-CONTRACT markers
    And no open task is orphaned by the rename

  Scenario: The migration ends with only historical exceptions remaining
    Given all identifier classes migrated
    When the inventory guard runs with the Class B allowlist emptied
    Then the only remaining MACF or macf occurrences are the recorded historical exceptions
