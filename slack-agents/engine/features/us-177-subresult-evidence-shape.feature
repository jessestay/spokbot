Feature: US-177 — Sub-results carry structured tool work; the parent synthesizes
  As a Spokbot user waiting on a coordinated multi-agent job
  I want completed sub-results to carry their structured tool results
  and the coordinating parent to synthesize over executed sub-work
  So that orchestration evidence reflects real specialist work and
  delegated steps are performed once

  Scenario: A completed sub-agent result carries its tool results
    Given a sub-agent whose generation executed a fileWrite successfully
    When its handleDelegation returns a completed result
    Then the result carries the structured tool results with their ok flags

  Scenario: The parent counter counts a real handler's sub-result
    Given a completed sub-result returned by a real agent handler
    When the parent counts orchestration evidence
    Then the count equals the successful executions the sub-agent banked

  Scenario: A parent with banked sub-work is told to synthesize
    Given a coordinating parent whose sub-delegation banked a successful execution
    When the parent calls its generation
    Then it passes a positive orchestration evidence count
    And its context says the delegated work has already been executed
    And its context instructs it not to re-execute the delegated steps

  Scenario: A parent with no sub-work generates as before
    Given a coordinating parent with no completed sub-work
    When it calls its generation
    Then the count it passes is zero
    And its context carries no do-not-re-execute instruction

  Scenario: A failed sub-agent result stays a failure
    Given a sub-agent whose generation failed
    When its handleDelegation returns
    Then it returns the shared delegation-failure shape with no tool results attached
