Feature: Scheduled dispatch evidence — a scheduled post that did not fire is detected, never silently lost (US-191)
  As a Spokbot owner whose posts go out on a schedule, I
  want every scheduled reservation checked against
  published-post evidence, so that a post that never fired
  is surfaced as a defect the same day instead of being
  silently lost.
  (Acceptance suite: engine/tests/dispatch-evidence.test.js)

  Scenario: A reservation with matching published evidence fired
    Given a reservation whose own post identity and channel
      appear in the published evidence
    When dispatches are checked
    Then that reservation's status is fired

  Scenario: A cancelled reservation reads cancelled
    Given a reservation that was itself cancelled
    When dispatches are checked
    Then its status is cancelled, whether or not its time
      has passed

  Scenario: A reservation whose time has not come is pending
    Given a reservation whose scheduled time has not yet
      come
    When dispatches are checked
    Then its status is pending

  Scenario: A past reservation with no matching post is empty
    Given a reservation whose scheduled time has passed and
      no matching post exists in evidence
    When dispatches are checked
    Then its status is empty

  Scenario: A different post at the same time does not count as fired
    Given evidence holding a different post published at the
      same time on the same channel
    When dispatches are checked
    Then the reservation is not fired — matching is by post
      and channel identity, never by approximate time alone

  Scenario: The summary alarms exactly when an empty reservation exists
    Given check results that include at least one empty
      reservation
    When the check is summarized
    Then the summary counts each status and alarm is true,
      and given no empty reservations, alarm is false
