Feature: The proactivity sweep is scheduled work, not a library (US-151)
  As a Spokbot user, I want the crew's daily proactivity
  sweep to be declared in the engine schedule manifest and
  installed by the deployment, so that Bots offer work, flag
  problems, and follow up unprompted instead of only ever
  waiting to be tasked.
  (Acceptance suite: engine/tests/proactivity-schedule.test.js)

  Scenario: The sweep entry carries its id and a daily cadence
    Given the schedule contract
    When the sweep schedule entry is built
    Then it carries the stable sweep schedule id and a
      daily cadence

  Scenario: The sweep entry runs the existing sweep mechanism
    Given the schedule contract
    When the sweep schedule entry is built
    Then its command runs engine/proactivitySweep.js
      through the normal engine path

  Scenario: A correct manifest reports no sweep gap
    Given a schedule manifest that declares a correct
      sweep entry
    When schedule gaps are checked
    Then no gap is reported for the sweep

  Scenario: A manifest with no sweep entry names the gap
    Given a schedule manifest with no sweep entry
    When schedule gaps are checked
    Then the missing sweep entry is named as a gap

  Scenario: A misconfigured sweep command names the gap
    Given a schedule manifest whose sweep entry's command
      does not run the sweep script
    When schedule gaps are checked
    Then that misconfiguration is named as a gap

  Scenario: A sweep that never ran is due
    Given sweep state showing the sweep has never run
    When due-ness is decided for a day
    Then the sweep is due

  Scenario: A sweep that already ran today is not due
    Given sweep state showing the sweep already ran on
      that same Denver day
    When due-ness is decided
    Then the sweep is not due again that day

  Scenario: A sweep last run on an earlier day is due again
    Given sweep state showing the last run on an earlier
      Denver day
    When due-ness is decided for today
    Then the sweep is due

  Scenario: The timer spec is built from the entry
    Given the sweep schedule entry
    When a deployment timer spec is built
    Then it names a timer unit, a daily calendar trigger,
      and the entry's own command
