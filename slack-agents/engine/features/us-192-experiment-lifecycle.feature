Feature: Growth experiment lifecycle — test cells with pass and kill bars and grade dates (US-192)
  As a Spokbot owner running growth experiments, I want
  every new idea registered as a test cell carrying a
  hypothesis, a sample definition, a pass bar, a kill bar,
  and a grade date, and graded against those bars on that
  date, so that growth decisions follow proof instead of
  opinion and no experiment drifts ungraded.
  (Acceptance suite: engine/tests/experiment-lifecycle.test.js)

  Scenario: An incomplete spec is refused with every missing element named
    Given a spec missing one or more of hypothesis, sample,
      pass bar, kill bar, or grade date
    When a test cell is created
    Then the result is not valid, names every missing
      element, and no cell is created

  Scenario: A complete spec with a near grade date becomes a cell
    Given a complete spec whose grade date is within 14
      days of its creation date
    When a test cell is created
    Then the result is valid and the cell carries the spec's
      fields, an empty history, and is not yet graded

  Scenario: A grade date beyond 14 days is not a cell
    Given a complete spec whose grade date is more than 14
      days after its creation date
    When a test cell is created
    Then the result is not valid and gradeDate is named
      among the missing elements

  Scenario: Results grade against the bars set before the test ran
    Given a cell and results whose metric meets or beats the
      pass bar, hits or falls below the kill bar, or falls
      between the bars
    When the cell is graded
    Then the grade is pass, fail, or continue respectively

  Scenario: A second fail at the same funnel stage escalates
    Given a cell whose history already shows a fail at the
      same funnel stage and new results that would fail at
      that stage
    When the cell is graded
    Then the grade is escalate, not a second plain fail

  Scenario: Only ungraded cells whose grade date has arrived are due
    Given a list of cells with grade dates before, on, and
      after today, some already graded
    When due-for-grading is asked
    Then only the ungraded cells whose grade date has
      arrived are returned
