Feature: Terminal checkpoint evidence (US-167 / US-FW-087)
  Scenario: An evidence-backed terminal outcome may be returned
    Given a terminal checkpoint with a recorded response and a successful tool result
    When the terminal outcome is assessed
    Then the assessment is evidence-backed
  Scenario: An evidence-free terminal outcome must not satisfy a retry
    Given a terminal checkpoint with a recorded response and no tool results
    When the terminal outcome is assessed
    Then the assessment is evidence-free
  Scenario: The re-run 11 shape is evidence-free
    Given a done checkpoint with a recorded response whose attempt recorded no tool executions
    When the terminal outcome is assessed
    Then the assessment is evidence-free
  Scenario: A terminal checkpoint with no recorded response is distinct
    Given a terminal checkpoint with no recorded response
    When the terminal outcome is assessed
    Then the assessment is no-outcome
  Scenario: A non-terminal checkpoint is not judged by this assessment
    Given a running checkpoint with a recorded response and no tool results
    When the terminal outcome is assessed
    Then the assessment is not-terminal
  Scenario: Failed tool results are not evidence
    Given a terminal checkpoint whose only tool results failed
    When its evidence is assessed
    Then it has no checkpoint evidence and the assessment is evidence-free
  Scenario: The caller's checkpoint is never mutated
    Given a terminal checkpoint with a recorded response and tool results
    When its evidence is assessed
    Then the original checkpoint is unchanged
