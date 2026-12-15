Feature: Home automation runs in the home platform, verified after every change (US-196)
  As a homeowner whose Spokbot crew operates my smart home, I
  want my routines to live in the home platform with every
  device change verified by read-back, so that my home
  automations run in exactly one place and a change is only
  ever reported done when the device actually did it.
  (Acceptance suite: engine/tests/home-automation.test.js)

  Scenario: A migrated routine is marked for legacy removal
    Given a legacy routine and a platform automation that
      replaces it
    When a migration plan is built
    Then the routine's plan entry marks the legacy copy for
      removal and names the replacement

  Scenario: A plan never runs a routine in parallel with its replacement
    Given a set of legacy routines
    When a migration plan is built
    Then no plan entry marks a routine to run in parallel
      with its replacement, and every legacy routine appears
      exactly once

  Scenario: A routine with no replacement yet stays legacy-only
    Given a legacy routine that no platform automation
      replaces yet
    When a migration plan is built
    Then its plan entry is legacy_only with no replacement
      named

  Scenario: A device change counts only on matching read-back
    Given expected device states and read-back states that
      match them field for field
    When device state is verified
    Then every device reports a match and the overall result
      is ok

  Scenario: A differing or missing read-back does not verify
    Given an expected device state and a read-back state that
      differs in a field, or a device missing from the
      read-back
    When device state is verified
    Then that device reports no match and the overall result
      is not ok

  Scenario: A protected configuration change fails the run
    Given before and after snapshots in which a protected
      configuration's content changed
    When protected configurations are checked
    Then the changed configuration's name is returned, so
      the run is reported failed even though its own target
      change worked

  Scenario: Unprotected changes do not trip the guard
    Given before and after snapshots in which only
      unprotected configurations changed
    When protected configurations are checked
    Then no names are returned
