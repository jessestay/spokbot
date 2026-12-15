Feature: A thrown delegation failure is a failure (US-FW-072 / US-152)
  Persona campaign R-CEO-1 scored FAILS on 2026-12-02 because a
  generation throw was posted as a validated completion.

  Scenario: completed:false with failure text is not posted as a completion
    Given a delegation result with completed false and a non-empty failure-text response
    When finalizeDelegation runs
    Then the failure text is not posted, the claim is not completed, and a retry failure is recorded

  Scenario: workflow-nested completed:false is judged on the effective result
    Given a workflow-nested delegation result whose step result has completed false
    When finalizeDelegation runs
    Then the same failure handling applies

  Scenario: ok:false without a completed flag is a failure
    Given a delegation result with ok false and no completed flag
    When finalizeDelegation runs
    Then it is treated as a failure, not a completion

  Scenario: a thrown failure on the final attempt dead-letters with the visible notice
    Given a thrown-failure result on the final lifetime attempt
    When finalizeDelegation runs
    Then it dead-letters final and the visible failure notice is posted instead of the failure text

  Scenario: an explicit roadblock is not a thrown failure
    Given an explicit roadblock result
    When finalizeDelegation runs
    Then it is not recorded as a thrown-failure retry

  Scenario: execPM's throw catch returns the shared failure contract
    Given execPM's generation layer throws
    When its delegation handler catches the error
    Then the result is completed false, ok false, response null, with no retry promise

  Scenario: a normal completion still finalizes
    Given a completed result with a real body and evidence
    When finalizeDelegation runs
    Then it still finalizes and posts
