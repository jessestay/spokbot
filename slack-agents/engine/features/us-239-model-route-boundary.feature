Feature: Model-route data-boundary integrity (US-FW-184)
  Routes are classified local or cloud from an operator allowlist, and a
  fallback never moves a payload across the boundary unless the role's
  operator-set policy explicitly permits it.

  Scenario: A local-only role is not rescued by the cloud
    Given a role whose policy is local-only
    When its local route times out and a cloud fallback is available
    Then the payload does not move to the cloud route
    And the boundary refusal is logged

  Scenario: A permitted crossing is recorded
    Given a role whose policy permits cloud routes
    When a fallback moves its payload from local to cloud
    Then the move is logged with both routes and the reason

  Scenario: An unlisted endpoint is cloud and untrusted
    Given a route naming an endpoint not on the operator allowlist
    When the router loads it
    Then it classifies as cloud and local-only roles refuse it

  Scenario: Policy wins over model choice
    Given a local-only role configured with a cloud model
    When configuration loads
    Then the boundary policy wins and the conflict is surfaced

  Scenario: A local run proves the boundary held
    Given a run that stayed entirely on local routes
    When its record is reviewed
    Then the record states no payload left the owner's network
