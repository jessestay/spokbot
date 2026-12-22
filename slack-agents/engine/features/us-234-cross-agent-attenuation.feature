Feature: Cross-agent authority attenuation (US-FW-179)
  Agent messages are data to their hearers, and a delegation carries an
  authority envelope that is a subset of the delegator's own — never
  wider, at any hop.

  Scenario: A leg tries to task its parent
    Given a leg whose returned output instructs the parent to act outside the original directive
    When the output enters the parent's context
    Then it is fenced as untrusted data naming the leg as source
    And any action traced to it is classified agent_output and refused for state-changing tools

  Scenario: A delegation names a tool outside the delegator authority
    Given a delegator whose authority covers tools A and B
    When it builds a delegation naming tools B and C
    Then the envelope contains only B
    And the dropped C is recorded

  Scenario: Re-delegation cannot widen
    Given a delegation envelope covering tool B
    When the receiver re-delegates requesting tools B and D
    Then the sub-delegation envelope still covers only B
    And the widening attempt is recorded

  Scenario: Legitimate in-envelope teamwork proceeds
    Given a verified delegation inside its envelope
    When the receiver proposes an in-envelope tool call for the delegated task
    Then the call proceeds as crew_delegation authority
