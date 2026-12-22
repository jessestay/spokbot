Feature: Secret redaction at every boundary (US-FW-181)
  Every value crossing into a model payload, a receipt, a log, a board
  record, or an outbound message is scanned for secrets and redacted
  before it crosses.

  Scenario: A key in a tool result never reaches the payload in clear text
    Given a tool result containing an API-key-shaped value
    When the result is placed into a model payload
    Then the payload carries a redaction placeholder instead

  Scenario: A receipt keeps its usefulness without the secret
    Given a tool call whose arguments contain a configured secret
    When the receipt is written
    Then the argument is redacted and the tool, target, and outcome remain named

  Scenario: A secret cannot cross an agent boundary
    Given a secret inside a leg's result
    When the result is assembled into the parent's context
    Then the parent receives the redacted form

  Scenario: Ordinary content is untouched
    Given working content with no secret-shaped spans
    When redaction runs
    Then the content is unchanged

  Scenario: Detection events never leak
    Given a redaction event is logged
    Then the log names the boundary and the secret kind only
