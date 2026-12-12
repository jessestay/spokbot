Feature: Expert-network applications — same day, from the record only (US-207)
  As a Spokbot owner, I want every expert-network and survey
  invitation applied to the same day it surfaces, with
  screener answers drawn only from my record, so that no
  paid opportunity lapses unapplied and no answer is ever
  guessed in my name.
  (Acceptance suite: engine/tests/expert-applications.test.js)

  Scenario: A fresh invite is planned for the same day
    Given an invitation that surfaced today and has not been
      applied to
    When the application is planned
    Then the plan is to apply with the due marker same_day

  Scenario: A stale unapplied invite escalates
    Given an invitation that surfaced before today and is
      still unapplied
    When the application is planned
    Then the plan escalates with the reason missed_same_day

  Scenario: An applied invite needs no action
    Given an invitation that has already been applied to
    When the application is planned
    Then the plan is no action with the reason
      already_applied

  Scenario: A screener fully answerable from the record is answered
    Given screener questions whose fields are all present in
      the owner's record
    When the screener is answered
    Then every question is answered from the record and
      nothing is stopped

  Scenario: An unanswerable question stops the application, surfaced verbatim
    Given a screener question whose field the owner's record
      cannot truthfully answer
    When the screener is answered
    Then the answers so far are returned, the application
      stops at that question, and the stopped value is the
      exact question text

  Scenario: An unanswerable first question returns no answers
    Given a screener whose first question is unanswerable
      from the record
    When the screener is answered
    Then no answers are returned and the application stops
      at that first question

  Scenario: A standard platform consent is clicked on pre-authorization
    Given an invitation carrying a standard platform consent
    When the consent decision is made
    Then the decision is click

  Scenario: A substance restriction is surfaced
    Given an invitation carrying a consent that restricts
      the substance of the work
    When the consent decision is made
    Then the decision is surface

  Scenario: An unrecognized consent kind is surfaced
    Given an invitation carrying an unrecognized consent
      kind
    When the consent decision is made
    Then the decision is surface
