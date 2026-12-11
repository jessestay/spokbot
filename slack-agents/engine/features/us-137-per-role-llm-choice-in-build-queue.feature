Feature: Build-queue directives execute on each role's configured LLM (US-137)
  As a CEO running a Spokbot crew, I want each directive
  taken from the build queue to be executed by its role on
  that role's configured LLM, so that every piece of queued
  work runs on the model chosen for the role doing it, with
  the model actually used recorded on the run's receipt.
  (Acceptance suite: engine/tests/per-role-llm-queue.test.js)

  Scenario: A configured role's directive runs on its model
    Given a role with an explicit per-role model configured
    When a directive for that role is dispatched from the
      build queue
    Then the dispatch plan names the configured model and
      the receipt records it with source role

  Scenario: An unconfigured role's directive runs on the default
    Given a role with no per-role model configured
    When a directive for that role is dispatched from the
      build queue
    Then the dispatch plan names the global default local
      LLM and the receipt records it with source default

  Scenario: A saved config change governs the next directive
    Given a saved configuration change to a role's model
      between two dispatches
    When the next directive for that role is dispatched
    Then it plans on the newly configured model, with no
      restart and no code change

  Scenario: An unavailable override falls back, visibly
    Given a role whose configured override model is
      unavailable
    When a directive for that role is dispatched
    Then the plan dispatches on the global default, the
      receipt records the fallback and its reason, and the
      receipt never names the unavailable override as the
      model used

  Scenario: An unavailable default fails visibly
    Given the global default model itself is unavailable
    When a directive is dispatched
    Then the dispatch fails visibly with an error naming
      the default model, and no substitute model is
      silently chosen

  Scenario: Every dispatch carries its receipt
    Given any dispatched directive
    When its run receipt is reviewed
    Then the receipt names the role, the model actually
      used, and the source of the choice

  Scenario: Overrides are isolated per role at dispatch
    Given two roles where only one has a per-role override
    When directives for both are dispatched
    Then only the overridden role's plan uses the override
      model and the other role's plan is unaffected
