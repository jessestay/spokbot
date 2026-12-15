Feature: Capability claims are verified against the deployed artifact (US-203)
  As a Spokbot owner, I want every capability claim about a
  tool the crew runs to be graded against the deployed
  artifact itself at a pinned version, so that no plan is
  built on documentation for a different tool.
  (Acceptance suite: engine/tests/artifact-verification.test.js)

  Scenario: Matching artifact evidence verifies a claim
    Given a capability claim and artifact evidence from the
      deployed artifact with a matching artifact identity
    When the claim is assessed
    Then it is graded verified

  Scenario: Documentation alone is only a hypothesis
    Given a capability claim and documentation evidence only
    When the claim is assessed
    Then it is graded hypothesis, never verified

  Scenario: No evidence is unsupported
    Given a capability claim and no evidence at all
    When the claim is assessed
    Then it is graded unsupported

  Scenario: Sibling-project evidence does not verify, with docs present
    Given artifact evidence whose artifact identity does not
      match the claim's identity and documentation evidence
    When the claim is assessed
    Then it is graded hypothesis

  Scenario: Sibling-project evidence does not verify, with no docs
    Given artifact evidence whose artifact identity does not
      match the claim's identity and no documentation
      evidence
    When the claim is assessed
    Then it is graded unsupported

  Scenario: A fully preflighted plan passes
    Given a plan whose every load-bearing assumption names a
      read-only check step ordered before its first
      consuming step and marked as covering the consumer
      side
    When the plan is preflighted
    Then the result is ok

  Scenario: An assumption with no check step fails preflight
    Given a plan with an assumption that names no check step
    When the plan is preflighted
    Then the result is not ok and names that assumption as
      unchecked

  Scenario: A check ordered after the consuming step fails preflight
    Given a plan whose check step for an assumption is
      ordered at or after the first step that consumes the
      assumption
    When the plan is preflighted
    Then the result is not ok and names that assumption as
      unchecked

  Scenario: A shape-only check fails preflight
    Given a plan whose check for an assumption covers only
      the input's shape and not the consumer side
    When the plan is preflighted
    Then the result is not ok and names that assumption as
      unchecked

  Scenario: A check that is not read-only fails preflight
    Given a plan whose named check step is not a read-only
      step
    When the plan is preflighted
    Then the result is not ok and names that assumption as
      unchecked
