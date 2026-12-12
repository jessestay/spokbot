Feature: Standing watches — check on schedule, speak only on a trigger (US-205)
  As a Spokbot owner, I want standing watches that check on
  schedule and speak only when a trigger condition is
  actually met in a live check, so that routine checks stay
  silent and no watch ever spends my money on its own.
  (Acceptance suite: engine/tests/standing-watch.test.js)

  Scenario: A met trigger speaks, with its evidence
    Given observations from this run in which the trigger
      condition is met
    When the watch is evaluated
    Then it returns a triggered state with the meeting
      observation as evidence and the action report_trigger

  Scenario: An unmet trigger stays silent
    Given observations from this run in which the trigger
      condition is not met
    When the watch is evaluated
    Then it returns a silent state and no report

  Scenario: No observations stays silent
    Given no observations at all
    When the watch is evaluated
    Then it returns a silent state

  Scenario: A previous run's observation cannot trigger
    Given an observation that meets the trigger condition
      but was observed before this run started
    When the watch is evaluated
    Then it stays silent

  Scenario: A watch never returns a purchase or booking action
    Given a triggered watch result
    When its action is inspected
    Then the action is report_trigger and never a purchase
      or booking action in any state

  Scenario: A read-only plan passes the guard
    Given a watch plan whose actions are all read-only
    When the read-only guard checks it
    Then the guard returns true

  Scenario: A plan carrying a purchase or booking action fails the guard
    Given a watch plan carrying a purchase or booking
      action, whether as a single action or in an actions
      list
    When the read-only guard checks it
    Then the guard returns false
