Feature: The finance brake — a mechanical high-water-mark guardrail (US-194)
  As a Spokbot owner with money at risk in a position, I
  want a mechanical brake that fires at 85 percent of the
  account's high-water mark, refuses to act on numbers that
  do not reconcile, and produces an ordered de-risk plan as
  data, so that a drawdown triggers a pre-decided protective
  plan instead of an improvised decision under pressure.
  (Acceptance suite: engine/tests/finance-brake.test.js)

  Scenario: The trigger is 85 percent of the high-water mark, rounded to cents
    Given a high-water mark
    When the trigger is computed
    Then it is 85 percent of the high-water mark, rounded to
      cents

  Scenario: A reconciled total at or below the trigger fires the brake
    Given a reconciled total at or below the trigger
    When the brake is evaluated
    Then fired is true, dataFailure is false, and distance
      is the total minus the trigger

  Scenario: A reconciled total above the trigger does not fire
    Given a reconciled total above the trigger
    When the brake is evaluated
    Then fired is false and dataFailure is false

  Scenario: Numbers that do not add up never fire the brake
    Given components that do not sum to the stated total
    When the brake is evaluated
    Then dataFailure is true and fired is false, even if the
      stated total sits at or below the trigger

  Scenario: The de-risk plan is ordered, data only, and ends with a verify step
    Given a position state
    When a de-risk plan is produced
    Then it is data only, ordered cancel resting orders,
      close the position, verify zero open orders, record
      the event, and a final verify step, and it names the
      survivor-order rule that no resting order may survive
      on a closed contract
