Feature: US-169 — Package receipts come from the run ledger, and echo or off-target legs are gaps
  US-FW-089 (Gate 3, R-CEO-2 re-run 13): the assembled package's
  receipts line credited fileRead, which never ran; the CCO leg
  wrote its own task instruction into a file and reported it as
  the draft; the CRO leg researched example.com for a launch task.

  Scenario: The receipts line names only the run ledger's successful tools
    Given a run ledger with successful receipts for webFetch and fileWrite
    And a sub-result carrying its own receipt claiming fileRead succeeded
    When the team package is assembled
    Then the receipts line names webFetch and fileWrite only

  Scenario: Leg-carried receipts alone never populate the receipts line
    Given an empty run ledger
    And sub-results carrying their own successful receipts
    When the team package is assembled
    Then the receipts line records that no receipts were recorded

  Scenario: An echo-write leg is a gap, not content
    Given a completed leg whose read-back artifact content is its own task instruction text
    When the leg is judged with its task text supplied
    Then it is not usable and assembles as an explicit gap

  Scenario: A genuine file deliverable is not an echo
    Given a completed leg whose artifact content differs substantively from its task instruction
    When the leg is judged with its task text supplied
    Then it stays usable

  Scenario: An off-target placeholder research leg is a gap
    Given a completed research leg whose only fetched source is example.com
    And a package task that never mentions example.com
    When the leg is judged with the task text supplied
    Then it is not usable and assembles as an explicit gap

  Scenario: A placeholder source the task asked about stays usable
    Given a completed research leg that fetched example.com
    And a task that itself asks about example.com
    When the leg is judged with the task text supplied
    Then it stays usable

  Scenario: An on-target research leg stays usable
    Given a completed research leg that fetched spokbot.org for a Spokbot launch task
    When the leg is judged with the task text supplied
    Then it is included as package content

  Scenario: Echo, off-target, and missing legs are all gaps
    Given a package whose expected legs are an echo-write leg, an off-target research leg, and a missing leg
    When the team package is assembled with the task text and run ledger supplied
    Then all three legs are explicit gaps and the package is not complete

  Scenario: Without a task text the new rules make no judgement
    Given a completed leg judged with no task text supplied
    When the echo and relevance rules are evaluated
    Then the pre-existing usability rules apply exactly as before
