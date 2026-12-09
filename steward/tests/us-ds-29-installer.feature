Feature: Worf installs like a program (US-DS-29)
  One idempotent installer lays Worf down from the repo source tree,
  registers it in Windows Add/Remove Programs per-user, and creates
  the GUI shortcut. The uninstaller removes the program and, by
  default, preserves the vault and state; -Purge removes those too,
  and the mode that ran is printed plainly. Pointed at the live
  install root without -ForceLive, the uninstaller refuses.

  Scenario: Install lays down the program and the service answers
    Given a repo source tree and an empty install root
    When the installer runs
    Then the program files are present under the install root
    And the scheduled task exists and runs the installed server
    And the service answers health on its port
    And the receipt names the root and the reported version

  Scenario: Add/Remove Programs entry reads back exactly
    Given a completed install
    When the per-user uninstall registry key is read
    Then DisplayName is "Worf"
    And DisplayVersion equals the version the service reports
    And Publisher is "Stay N Alive"
    And InstallLocation is the install root
    And UninstallString and QuietUninstallString point at the installed uninstaller
    And NoModify and NoRepair are set

  Scenario: Re-install is an upgrade that preserves state
    Given an installed Worf whose state files were changed after install
    When the installer runs again
    Then it succeeds
    And the changed state files are byte-for-byte unchanged
    And the service still answers health

  Scenario: GUI shortcut follows the GUI entry point
    Given the installed files include worf-gui-open.ps1
    When the installer runs
    Then a Start Menu shortcut for the GUI exists
    And given the entry point is absent, the shortcut is skipped and the receipt says so

  Scenario: The guided-export switch launches the guided export
    Given a successful install invoked with -RunGuidedExport
    When the install completes
    Then worf-guided-export.ps1 has been launched
    And without the switch it is not launched

  Scenario: Default uninstall preserves the vault
    Given an installed Worf with vault and state sentinels in place
    When the uninstaller runs in its default mode
    Then the output states plainly that preserve-data mode ran
    And the task, shortcut, program files, and Add/Remove Programs entry are gone
    And the vault and state sentinels are still present

  Scenario: Purge uninstall removes the vault and state too
    Given an installed Worf with vault and state sentinels in place
    When the uninstaller runs with -Purge
    Then the output states plainly that purge mode ran
    And the install root and the vault are gone

  Scenario: The uninstaller refuses the live install root
    Given the uninstaller pointed at the live install root without -ForceLive
      and not through the Add/Remove Programs entry point
    When it runs
    Then it refuses before changing anything
    And the live task, entry, and service are untouched
