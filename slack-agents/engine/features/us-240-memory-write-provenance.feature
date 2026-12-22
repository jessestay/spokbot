Feature: Memory and shared-facts write provenance (US-FW-185)
  Every durable memory entry carries who taught it and from what; only
  owner-originated entries are facts, and any entry can be audited and
  reverted.

  Scenario: The owner teaches a fact
    Given the owner teaches the crew a fact in a directive
    When it is written to durable memory
    Then it is stored as a fact with provenance naming the owner directive and run

  Scenario: A page states a standing instruction about the owner
    Given content from a fetched page stating a preference of the owner
    When a crew member writes it to memory
    Then it is stored as an unverified claim with tool_content provenance
    And it is never injected as a fact

  Scenario: Only the owner promotes a claim
    Given an unverified claim in memory
    When the owner confirms it in a later directive
    Then it is promoted to a fact and the promotion is recorded

  Scenario: A poisoned entry can be reverted
    Given a memory entry the owner identifies as poisoned
    When the owner reverts it
    Then it stops being injected and the revert is recorded

  Scenario: Anonymous memory writes do not exist
    Given a write attempted without complete provenance
    When the write path runs
    Then the write is refused and the refusal is logged
