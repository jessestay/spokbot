Feature: Runaway and autonomy bounds (US-FW-186)
  Every run is bounded as a whole across all its legs, directive sources
  are rate-limited, and autonomous duties run on a restricted tool
  profile.

  Scenario: The aggregate ceiling halts the run
    Given a run whose legs collectively reach the aggregate tool-call ceiling
    When any leg proposes the next tool call
    Then the call does not start and the run halts in an orderly wind-down
    And a budget event is surfaced to the owner

  Scenario: Parallel legs share one budget
    Given legs working in parallel
    When they charge tool calls and model work
    Then all charges accumulate against the one shared budget

  Scenario: A directive source is rate-limited
    Given a source exceeding its configured intake rate
    When further directives arrive inside the window
    Then they are refused at intake and the refusals are logged

  Scenario: An autonomous duty cannot send
    Given an autonomous duty firing with no live owner directive
    When it proposes a send, publish, spend, or destructive call
    Then the call is refused under the autonomous profile

  Scenario: An owner-armed scheduled action proceeds
    Given an owner directive that armed a named autonomous action
    When the duty fires
    Then the named action is permitted and the arming is recorded
