Feature: Checkpoint resume shape (US-165 / US-FW-085)
  Scenario: A terminal checkpoint is not re-driven
    Given a checkpoint with status done whose history ends with an assistant message
    When resume is assessed
    Then the assessment is complete and no resume messages are prepared
  Scenario: An assistant-ending history gains a continuation turn
    Given a running checkpoint whose history ends with an assistant message
    When resume messages are prepared
    Then a user-role continuation turn is appended after the assistant message
  Scenario: A user-ending history is ready unchanged
    Given a running checkpoint whose history ends with a user message
    When resume messages are prepared
    Then the history is returned unchanged and the assessment is ready
  Scenario: A tool-ending history is ready unchanged
    Given a running checkpoint whose history ends with a tool message
    When resume messages are prepared
    Then the history is returned unchanged and the assessment is ready
  Scenario: An empty history is a clean start
    Given a checkpoint with no messages
    When resume is assessed
    Then the assessment is ready and the prepared history is empty
  Scenario: The caller's checkpoint is never mutated
    Given a running checkpoint whose history ends with an assistant message
    When resume messages are prepared
    Then the original checkpoint messages are unchanged
