Feature: Roles ship with best-fit default LLM assignments (US-142)
  As a Spokbot operator, I want every role in the shipped
  roster to carry a curated default model assignment
  chosen as the best fit for that role's work at ship
  time, so that a fresh crew is already specialized before
  anyone configures anything.
  (Acceptance suite: engine/tests/shipped-role-defaults.test.js)

  Scenario: Every role resolves to its shipped assignment with zero configuration
    Given a fresh crew with zero operator model
      configuration
    When any roster role's effective model is resolved
    Then it is that role's shipped best-fit assignment,
      not the crew default

  Scenario: Shipped assignments are versioned data, not routing logic
    Given the shipped product
    When its model assignments are inspected
    Then every role's shipped assignment is data in the
      shipped configuration, versioned with the product,
      and no routing logic hard-codes a role's model

  Scenario: An operator override wins over the shipped default
    Given a role with a shipped default assignment and an
      operator override for that role
    When the role's effective model is resolved
    Then the operator override wins over the shipped
      default, and removing the override restores the
      shipped default

  Scenario: The receipt records where the model came from
    Given any dispatched directive
    When its run receipt is reviewed
    Then the receipt records whether the model used came
      from the shipped default, an operator override, or
      the crew-default fallback

  Scenario: The video specialist ships covered too
    Given the shipped roster
    When the video specialist role's assignment is checked
    Then the video specialist ships with its own best-fit
      default assignment, covered by this story without
      modifying US-FW-058
