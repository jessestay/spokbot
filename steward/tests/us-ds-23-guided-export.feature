Feature: Worf runs the Brave export; the owner only authenticates (US-DS-23)
  Worf drives Brave's own password export up to the Windows authentication
  prompt and takes over again when the export file lands. The OS credential
  prompt is the owner's, in person, every time: the tool never types,
  stores, requests, or bypasses it. Apple Passwords has no export on
  Windows, so there is no Apple guided export.

  Scenario: Launch lands on the export page with the button present
    Given Brave is running with its debugging port or not running at all
    When the guided export launches in launch-only mode
    Then Brave shows the Password Manager settings page
    And the "Export passwords / Download file" button is present
    And the run reports the launched state and exits without watching

  Scenario: The authentication prompt is a hard stop
    Given the export page is ready
    When the guided export triggers the Download file action
    Then it reports the waiting_for_authentication state
    And the only manual steps left are the owner's authentication
    And the tool contains no code path that reads the OS credential

  Scenario: A matching export file is imported and destroyed
    Given the tool is watching a folder
    When a new Brave-format CSV appears in that folder
    Then the tool announces the detection
    And it runs the import dry-run and reports the counts
    And it runs the real import
    And the new keys are proven present
    And the plaintext file is destroyed

  Scenario: A non-matching CSV is left alone
    Given the tool is watching a folder
    When a new CSV appears whose header matches no export format
    Then the file is left exactly as it was
    And the mismatch is reported
    And nothing is imported from it

  Scenario: No export before the timeout is a quiet blocked result
    Given the tool is watching an empty folder
    When the timeout passes with no export file
    Then the tool reports that no export was completed
    And nothing is imported
    And one audit line records the run

  Scenario: Non-interactive runs report JSON states
    Given the tool is invoked with no console attached
    When it runs
    Then every state transition is one JSON line on stdout
    And the waiting_for_authentication state is among them in a full run

  Scenario: Tests never produce a real export
    Given the automated suite
    Then the launch test stops at the export page with the button present
    And the watch tests use fixture CSVs only
    And no test clicks the Download file button
