Feature: A camera counts as live only on proof at every hop (US-197)
  As a homeowner whose Spokbot crew watches my cameras, I
  want a camera to count as live only when its stream, its
  discovery, and its account login are each proven, so that
  the crew never reports a camera online on the strength of
  a frozen picture, a config entry, or a process that merely
  started.
  (Acceptance suite: engine/tests/camera-verification.test.js)

  Scenario: Differing frames prove a live stream
    Given two frame payloads captured seconds apart that
      differ
    When stream liveness is verified
    Then the result is live

  Scenario: Identical frames are a stale stream, not a live camera
    Given two frame payloads captured seconds apart that are
      identical
    When stream liveness is verified
    Then the result is stale

  Scenario: A missing frame makes liveness unknown
    Given a missing frame on either side of the comparison
    When stream liveness is verified
    Then the result is unknown

  Scenario: A configured camera the account never discovered is not enabled
    Given a configured camera that the account's discovery
      never returned
    When camera enablement is planned
    Then that camera is reported not_discovered and is not
      enabled

  Scenario: A discovered camera with no network presence needs a physical step
    Given a discovered camera with no network presence
    When camera enablement is planned
    Then that camera is reported needs_physical_step,
      naming the human power step, and is never reported as
      online

  Scenario: A discovered, present, configured camera is ready
    Given a discovered camera with network presence that is
      also configured
    When camera enablement is planned
    Then that camera is reported ready

  Scenario: An authenticated success from the account proves the login
    Given a bridge login result carrying an authenticated
      success from the account itself
    When the login is checked
    Then it is reported proven

  Scenario: A running process or an error is not login proof
    Given a bridge result showing only that the process is
      running, or a login attempt that returned an error
    When the login is checked
    Then it is reported not proven, with a reason
