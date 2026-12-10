Feature: US-DS-30 — Run Worf from a native Windows desktop app
  As Jesse, I want a native Windows app to configure and run Worf,
  so that managing my vault never requires a browser.
  (Scenarios written from the acceptance criteria in
  stories/data-steward-stories-2026-12-09-native-app.md BEFORE the
  implementation existed.)

  Scenario: The app builds from source with the in-box compiler
    Given the repo source tree on the desktop
    When the build script runs
    Then WorfApp.exe is produced by the .NET Framework csc.exe that
      ships with Windows, with no downloaded SDK

  Scenario: The app is a native window, not a browser
    Given the app is launched through its launcher
    Then its own process runs with a window titled for Worf
    And no browser is opened at any point

  Scenario: The token stays in memory
    Given the launcher decrypted the owner token from Worf's token store
    When the app runs and its log is inspected
    Then the log holds actions, key names, and receipts only
    And the token appears in no file the app writes

  Scenario: Launched without the launcher, the app is inert
    Given WorfApp.exe is started directly with no token in its environment
    When the window opens
    Then it shows an unauthenticated state and every action is disabled

  Scenario: Status shows the service, never a value
    Given the app is running authenticated
    When the status view loads
    Then it shows the steward health and version, the key count, the
      feature states, and recent audit events — metadata only

  Scenario: Entries are metadata only, with no reveal
    Given the entries view loads
    Then every registered key is listed with class, metadata, and presence
    And no secret value and no reveal control exists anywhere in the app

  Scenario: Add an entry through the backend
    Given a new key, class, and value in the add form
    When the add is submitted
    Then the backend stores it through the vault write path, rebuilds
      the registry, restarts the service, and proves presence
    And the entries list shows the new key

  Scenario: Replace a value and edit metadata
    Given an existing entry
    When its value is replaced, Then the backend verifies by length-only
      read-back
    When its class or metadata is edited, Then the change lands through
      the governed helpers and the list shows it

  Scenario: Delete requires confirmation
    Given an entry and no confirmation, When delete is attempted,
      Then nothing is deleted
    Given an entry and an explicit confirmation, When delete runs,
      Then the backend removes it and proves absence

  Scenario: A one-time code shows in the window only
    Given a TOTP entry
    When "Get code" is clicked
    Then the current code and its seconds-remaining show in the app window
    And the code appears in no log or file

  Scenario: Import is invoked, not reimplemented
    Given an export file the owner produced
    When the dry-run runs, Then the counts-and-sites report shows and
      the file is left in place
    When the import runs, Then the report shows and the plaintext file
      is destroyed on full success

  Scenario: Feature toggles take effect live
    Given a feature toggle in the app
    When it is turned off and back on
    Then the state persists in Worf's feature state file with no
      service restart, and the status view shows each state

  Scenario: Posture is findings only
    Given the posture view
    When the check runs
    Then Worf's posture script reports an overall verdict with one row
      per check, and nothing on the host is changed by the app

  Scenario: Authorized AIs are display-safe
    Given the Authorized AIs panel loads
    Then clients are listed with name, tier, status, issued date, and
      last-used time only — no credential value ever

  Scenario: The app installs alongside Worf like a program
    Given the app installer runs against a Worf install root
    Then the app is built from source, WorfApp.exe and its launcher land
      in bin, the app source lands in the app folder, Desktop and Start
      Menu shortcuts for the app exist, and the receipt reports the app
      as installed, under Worf's existing Add/Remove Programs entry
    Given the app uninstaller
    Then the app shortcuts and the app's program files are removed and
      the vault, Worf's state, and the service are untouched
    Given either script pointed at a root that is not a Worf install
    Then it refuses before changing anything

  Scenario: The suite leaves the machine as it found it
    Given the whole suite has run
    Then no fake test value and no generated code appears in any output
      or log, every fake entry is removed, and every toggle is restored
