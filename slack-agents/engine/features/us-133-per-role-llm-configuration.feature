Feature: Each role runs on its own configured LLM (US-133)
  As a person running a Spokbot crew, I want each role to be
  able to run on a different LLM when I choose one for it in
  the configuration settings — while every role without its
  own choice keeps using the one default local LLM chosen
  for the whole crew — so that each role can use the model
  best suited to its work without forcing one model on the
  entire team.
  (Acceptance suite: engine/tests/per-role-llm-resolution.test.js)

  Scenario: A role with no override runs on the global default
    Given no per-role model override is configured for a role
    When that role's model is resolved
    Then it resolves to the global default local LLM with
      source default

  Scenario: A role with an override runs on its configured model
    Given a per-role model override is configured for one role
    When that role's model is resolved
    Then it resolves to the configured model with source role

  Scenario: One role's override does not affect another role
    Given a per-role model override is configured for one role
    When another role's model is resolved
    Then it still resolves to the global default local LLM

  Scenario: A cleared override returns the role to the default
    Given a per-role override that has been cleared in
      configuration
    When that role's model is next resolved
    Then it resolves to the global default local LLM, with
      no code change required at any point

  Scenario: A configuration change is the source of truth
    Given two configuration snapshots that differ in one
      role's override
    When the role's model is resolved under each snapshot
    Then each resolution returns the model its own snapshot
      names

  Scenario: An unavailable override falls back, recorded
    Given an override naming a model that is unavailable
    When the role's model is resolved
    Then it resolves to the global default model with source
      fallback, the requested override is recorded as the
      fallback reason, and the resolved model is never the
      unavailable override

  Scenario: Effective assignments are visible in one place
    Given the configuration settings surface
    When an operator lists the effective model assignments
    Then every role appears with its effective model —
      override or inherited default — and the source of the
      choice
