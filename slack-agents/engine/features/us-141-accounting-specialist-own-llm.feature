Feature: The existing CFO role runs on its own domain-chosen LLM for accounting work (US-141)
  As a CEO running a Spokbot crew, I want the team's
  existing CFO role to run on its own configured LLM
  chosen for accounting and finance work, so that
  accounting directives — reconciliations, bookkeeping
  closes, financial reports — are handled by the CFO on
  the model best suited to that work instead of whatever
  model the crew default assigns.
  (Acceptance suite: engine/tests/accounting-specialist-role.test.js)

  Scenario: A reconciliation directive routes to the CFO
    Given a roster that includes the CFO role
    When a directive to reconcile accounts is routed
    Then it is assigned to the CFO role

  Scenario: A report or close directive routes to the CFO
    Given a roster that includes the CFO role
    When a directive to produce a financial report or close
      the books is routed
    Then it is assigned to the CFO role

  Scenario: A non-accounting directive never routes to the CFO
    Given a roster that includes the CFO role
    When a directive whose work is not accounting is routed
    Then it is never assigned to the CFO role

  Scenario: The CFO's model assignment is its own
    Given per-role configuration where the CFO has its own
      configured LLM
    When the CFO's effective model is resolved
    Then it is the CFO's configured model, independent of
      other roles' overrides and of the crew default

  Scenario: No CFO on the roster, no CFO assignment
    Given a roster with no CFO role
    When an accounting directive is routed
    Then the CFO is never named as its assignee and the
      directive follows the normal routing path

  Scenario: A finished accounting task returns figures plus source records
    Given a finished accounting task
    When its deliverable is checked
    Then it is complete only when it returns both the
      figures and the source records they reconcile to,
      and a result missing either is reported incomplete,
      naming what is missing

  Scenario: The CFO ships with a best-fit default model
    Given a fresh crew with no operator model configuration
    When the CFO's effective model is resolved
    Then it is the CFO's shipped best-fit default
      assignment, not the crew default, and an operator
      override replaces the shipped default while removing
      the override restores it
