Feature: US-179 — Finalize counts structured sub-work as evidence
  As a Spokbot user waiting on a coordinated multi-agent job
  I want finalization to count a completed sub-agent's successful
  structured tool executions as verifiable evidence
  So that verified team work is posted instead of dead-lettered
  because no URL or metric appeared in the reply prose

  Scenario: A completed sub-agent's fileWrite is the evidence basis
    Given a parent with no successful receipts and no checkable reply reference
    And a completed sub-result carrying a successful structured fileWrite
    When finalization assesses verifiable evidence
    Then evidence is present with basis "sub-result-work"

  Scenario: Sub-result prose alone is not evidence
    Given only a completed sub-result's prose, bare task ID, or evidence marker
    When finalization assesses verifiable evidence
    Then no verifiable evidence is present

  Scenario: Failed sub-work is not evidence
    Given a failed sub-result or one whose tool attempts all failed
    When finalization assesses verifiable evidence
    Then no verifiable evidence is present

  Scenario: Existing bases are preserved
    Given a checkable parent reply, parent receipts, or checkable sub-result text
    When finalization assesses verifiable evidence
    Then the basis is "response-text", "tool-receipts", or "sub-result-text" respectively
