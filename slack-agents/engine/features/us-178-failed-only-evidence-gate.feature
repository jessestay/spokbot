Feature: US-178 — Failed-only tool work reaches the evidence gate
  As a Spokbot user waiting on a coordinated multi-agent job
  I want a local-route final answer judged whenever the run banked
  no successful tool work of its own, even after failed attempts
  So that verified sub-work can be the recorded basis for completion
  and a failed attempt alone never makes an answer look done

  Scenario: A failed-only parent completes on orchestration work
    Given an evidence-required local-route parent whose only own tool attempt failed
    And its counted orchestration evidence is positive
    When it produces its final text
    Then the evidence gate allows it as "orchestration_work"
    And that reason is visible in the gate log

  Scenario: A failed-only action run without sub-work is rejected
    Given an evidence-required local-route run whose only own tool attempt failed
    And it has no orchestration evidence
    When it produces final text
    Then it fails as "no_result"

  Scenario: Successful own work still completes after a failure
    Given a local-route run with one failed attempt and one successful execution
    When it produces final text
    Then it completes on its own successful tool work

  Scenario: A failed-only memory answer keeps the US-136 allowance
    Given a non-evidence-required local-route run whose only own tool attempt failed
    And injected memory records back the answer
    When it produces final text
    Then the gate allows it as "memory_answer"

  Scenario: A failed-only unsupported local answer is rejected
    Given a local-route run whose only own tool attempt failed
    And it has neither injected memory nor orchestration evidence
    When it produces final text
    Then it fails as "no_result"

  Scenario: Cloud-route behavior is unchanged
    Given a non-local-route run whose only own tool attempt failed
    When it produces final text
    Then the local quality gate does not change its completion
