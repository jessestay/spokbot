Feature: The existing Lawyer role runs on its own domain-chosen LLM (US-140)
  As a CEO running a Spokbot crew, I want the team's
  existing Lawyer role to run on its own configured LLM
  chosen for legal work, so that legal directives —
  contract review, legal analysis, compliance questions —
  are handled by the Lawyer on the model best suited to
  legal reasoning instead of whatever model the crew
  default assigns.
  (Acceptance suite: engine/tests/legal-specialist-role.test.js)

  Scenario: A contract-review directive routes to the Lawyer
    Given a roster that includes the Lawyer role
    When a directive to review a contract is routed
    Then it is assigned to the Lawyer role

  Scenario: A legal-analysis directive routes to the Lawyer
    Given a roster that includes the Lawyer role
    When a directive to analyze a legal or compliance
      question is routed
    Then it is assigned to the Lawyer role

  Scenario: A non-legal directive never routes to the Lawyer
    Given a roster that includes the Lawyer role
    When a directive whose work is not legal is routed
    Then it is never assigned to the Lawyer role

  Scenario: The Lawyer's model assignment is its own
    Given per-role configuration where the Lawyer has its
      own configured LLM
    When the Lawyer's effective model is resolved
    Then it is the Lawyer's configured model, independent
      of other roles' overrides and of the crew default

  Scenario: No Lawyer on the roster, no Lawyer assignment
    Given a roster with no Lawyer role
    When a legal directive is routed
    Then the Lawyer is never named as its assignee and the
      directive follows the normal routing path

  Scenario: A finished legal task returns document plus citations
    Given a finished legal task
    When its deliverable is checked
    Then it is complete only when it returns both the
      document or analysis and its sources or citations,
      and a result missing either is reported incomplete,
      naming what is missing

  Scenario: The Lawyer ships with a best-fit default model
    Given a fresh crew with no operator model configuration
    When the Lawyer's effective model is resolved
    Then it is the Lawyer's shipped best-fit default
      assignment, not the crew default, and an operator
      override replaces the shipped default while removing
      the override restores it
