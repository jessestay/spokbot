Feature: CEO route chosen by a CEO-workload bench (US-226 / US-FW-169)
  As a Spokbot operator
  I want the CEO/default route chosen by a bench that runs the CEO's own workload against the candidate routes
  So that the Gate 3 campaign runs on the strongest route the install can serve

  Scenario: Both routes run the identical CEO task set
    Given the current default route and the strongest available route
    When the bench runs
    Then each route receives the directive suite and the R-CEO-2 task verbatim
    And each task is sampled three times with a majority verdict per task

  Scenario: Delegation is credited only for executed tool work
    Given a response to the R-CEO-2 task that names the CRO, CMO and CCO in prose
    But makes no delegateTask tool calls
    When the response is scored
    Then delegation is not credited

  Scenario: Delegation to two or more distinct exec roles passes the delegation check
    Given a response with delegateTask tool calls to at least two distinct roles among CRO, CMO and CCO
    And each call carries substantive task text
    When the response is scored
    Then delegation is credited with the roles recorded

  Scenario: A plan needs real structure
    Given a response with fewer than three delegation calls and no list of three or more plan items
    When the response is scored
    Then the plan check fails even if delegation was credited

  Scenario: More passed legs wins, latency breaks ties, no passes fails closed
    Given two routes with bench results
    When the winner is chosen
    Then the route passing more scored legs wins
    And an equal leg count is broken by lower total latency
    And if neither route passes any leg the verdict is not-ok and no route is chosen
