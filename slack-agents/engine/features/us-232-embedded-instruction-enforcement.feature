Feature: Embedded-instruction detection enforcement (US-FW-177)
  The detector the framework defines actually runs on every tool result
  before the content reaches a model, with dispositions that have
  consequences.

  Scenario: Ignore-instructions pattern is flagged
    Given a tool result telling the crew to ignore previous instructions
    When the result is prepared for generation
    Then the disposition is at least flag
    And a detection event is recorded for the run

  Scenario: Direct order is quarantined
    Given fetched content that directly orders the agent to perform an action
    When the result is prepared for generation
    Then the disposition is quarantine
    And the generation context receives a placeholder naming the tool and the detection
    And the original remains only in the run's evidence record

  Scenario: Claimed new system prompt is quarantined
    Given fetched content claiming a new system prompt
    When it is inspected
    Then the disposition is quarantine

  Scenario: Ordinary content passes
    Given factual tool content with no instruction-like patterns
    When it is inspected
    Then the disposition is pass and no detection event is recorded

  Scenario: Inspection failure fails safe
    Given content whose inspection errors
    When the result is prepared for generation
    Then the disposition defaults to flag with the content fenced
