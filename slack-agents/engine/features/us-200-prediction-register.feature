Feature: The prediction register: dated, falsifiable, graded on time (US-200)
  As the owner making decisions on the Spokbot crew's
  forecasts and test plans, I want every prediction
  registered with a pass bar and a grade date and graded
  when that date arrives, so that no prediction quietly
  expires unjudged and the crew's track record is a fact
  instead of a memory.
  (Acceptance suite: engine/tests/prediction-register.test.js)

  Scenario: A complete prediction registers with no verdict yet
    Given a prediction with a claim, a pass bar, a grade
      date, and an owner
    When it is registered
    Then the returned prediction carries all four fields
      with no verdict yet

  Scenario: An undated or bar-less prediction is rejected
    Given a prediction with no grade date, no pass bar, or
      neither
    When registration is attempted
    Then it is rejected and the rejection names each missing
      field

  Scenario: Due predictions are those whose grade date has arrived
    Given a register holding predictions with grade dates
      before, on, and after today, none of them graded
    When due predictions are asked for
    Then exactly those whose grade date has arrived are
      returned

  Scenario: A graded prediction is no longer due
    Given a register holding a graded prediction whose grade
      date has arrived
    When due predictions are asked for
    Then the graded prediction is not returned

  Scenario: Grading records the verdict and the deciding outcome
    Given an ungraded prediction
    When it is graded with a verdict and the outcome that
      decided it
    Then the prediction records both the verdict and the
      outcome

  Scenario: A graded prediction cannot be graded twice
    Given an already-graded prediction
    When grading is attempted again
    Then it is refused and the original verdict and outcome
      stand

  Scenario: Overdue ungraded predictions are named
    Given a register holding a prediction past its grade
      date with no verdict
    When overdue ungraded predictions are asked for
    Then that prediction is named, and a prediction due
      today but not yet past its date is not named overdue
