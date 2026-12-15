Feature: Calendar sync with a protected-calendar guard (US-188)
  As a Spokbot owner, I want my calendars managed and synced
  across systems with one protected calendar that sync can
  never write to, so that my schedule stays consistent
  everywhere without ever touching the calendar I marked
  off-limits.
  (Acceptance suite: engine/tests/calendar-sync.test.js)

  Scenario: A calendar on the forbidden id list is forbidden
    Given a calendar whose id is in the forbidden id list
    When the guard is checked
    Then the calendar is forbidden

  Scenario: A calendar matching a forbidden name pattern is forbidden
    Given a calendar whose name matches a forbidden name
      pattern, and a calendar matching neither list nor
      pattern
    When the guard is checked on each
    Then the name-matched calendar is forbidden and the other
      is not

  Scenario: An event aimed at a forbidden calendar is blocked
    Given an event whose target calendar is forbidden
    When a sync is planned
    Then the event lands in blocked and never in create or
      update

  Scenario: An unchanged event is skipped
    Given an event already present unchanged in the target
      calendar
    When a sync is planned
    Then the event lands in skip

  Scenario: Changed events update and new events create
    Given an event that is present but changed, and a new
      event
    When a sync is planned
    Then the changed event lands in update and the new event
      lands in create

  Scenario: A credential failure classifies as auth
    Given a credential or OAuth failure such as an expired or
      invalid token
    When the failure is classified
    Then it is classified as auth, distinct from other
      failures, so it is surfaced the same day

  Scenario: Transient and unknown failures classify distinctly
    Given a network or 5xx style failure, and any other
      failure
    When each failure is classified
    Then the network failure is transient and the other is
      unknown
