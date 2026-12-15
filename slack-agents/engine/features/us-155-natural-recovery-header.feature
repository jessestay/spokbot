Feature: US-155 — a recovered natural-language directive keeps its delegation header
  Persona campaign R-CEO-2 (Gate 3) failed because a natural-language
  task recovered after a crash was retried as bare plain text, which
  no agent's delegation parser accepts.

  Scenario: Plain natural text is wrapped for its target agent
    Given a plain natural-language task text and a known target agent
    When the delegation-header guarantee runs
    Then the result parses for that agent with the original task verbatim

  Scenario: An already-headered text for the same agent is unchanged
    Given a text carrying a delegation header for the same agent
    When the delegation-header guarantee runs
    Then the text is returned unchanged

  Scenario: Another agent's directive is never rewritten
    Given a text carrying a delegation header for a different agent
    When the delegation-header guarantee runs for another agent
    Then the text is returned unchanged

  Scenario: Unknown agent or empty text invents nothing
    Given an unknown agent id or an empty text
    When the delegation-header guarantee runs
    Then the text is returned unchanged

  Scenario: Wrapping is idempotent
    Given a wrapped natural text
    When the delegation-header guarantee runs a second time
    Then the result is identical

  Scenario: A swept plain-text claim requeues in executable form
    Given an expired claim storing a plain natural-language task for a known agent
    When the claim sweep recovers it into the retry queue
    Then the requeued text parses for that agent with the original task as the request

  Scenario: A swept headered claim requeues byte-identical
    Given an expired claim storing a headered directive
    When the claim sweep recovers it
    Then the requeued text is byte-identical to the stored text

  Scenario: The R-CEO-2 shape cannot recur
    Given a natural task claimed in plain form whose process dies before settling
    When the claim is swept and the retry is drained
    Then the drained text is accepted by the target agent's delegation parser
