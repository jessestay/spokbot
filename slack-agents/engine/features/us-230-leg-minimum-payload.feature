Feature: Leg-turn ceiling accommodates the leg's minimum payload (US-FW-175 / US-230)
  A leg turn must never be refused for a payload it cannot go below.

  Scenario: A leg whose minimum exceeds the 2,500 target but fits the hard ceiling runs
    Given a leg turn at live tool scale whose minimum shaped payload is above 2,500 and at or below 3,200 tokens
    When the payload is shaped
    Then it is not over-budget and its estimate is at most 3,200 tokens

  Scenario: A leg whose minimum exceeds the hard ceiling is still refused fast
    Given a leg turn whose minimum shaped payload exceeds 3,200 tokens
    When the payload is shaped
    Then it is reported over-budget

  Scenario: A leg that fits the target ceiling is unchanged
    Given a leg turn whose minimum shaped payload fits within 2,500 tokens
    When the payload is shaped
    Then its estimate stays at or below 2,500 tokens

  Scenario: Non-leg turns are unchanged
    Given a non-leg turn at live tool scale
    When its payload is shaped
    Then shaping behaves as today against the 5,000-token budget

  Scenario: The hard ceiling leaves generation time inside the deadline
    Given the hard ceiling constant
    When its ingestion time is computed at 21 tokens per second
    Then it is at most 160 seconds of the 240-second step deadline
