Feature: The owner manages Worf from a local GUI (US-DS-21)
  The GUI is a companion process beside the steward service: it binds
  127.0.0.1 only, rides Worf's existing token auth, reads through the
  service, and writes through the vault's own scripts. Values are masked
  everywhere except an explicit per-item reveal on the owner's own screen.

  Scenario: The GUI serves locally and reports Worf's status
    Given the GUI is running on the desktop
    When the owner opens the GUI page
    Then the page is served from 127.0.0.1 and no other bind address
    And the status shows the steward health, version, and key count

  Scenario: Unauthenticated API requests are refused
    Given the GUI API
    When a request arrives with no credential
    Then it is refused with 401 and nothing is read or written
    When a request arrives with a wrong credential
    Then it is refused with 401
    When a request arrives with the Worf owner token
    Then it succeeds

  Scenario: The entries list never carries a value
    Given registered keys in Worf
    When the entries view loads
    Then each key is listed with class, metadata, and presence
    And no secret value appears anywhere in the response

  Scenario: Reveal is explicit, per item, and never logged
    Given a fake test entry in the vault
    When the owner reveals that one entry
    Then the value is returned for that item only
    And an audit line records the reveal as metadata only
    And neither the audit log nor the GUI log contains the value

  Scenario: Adding an entry registers and proves it
    Given the add form
    When the owner submits a new key with a class and a value
    Then the value is stored through the vault's own write path
    And the registry is rebuilt without losing any existing key's class
    And a presence check proves the new key

  Scenario: Editing a value replaces it through the vault path
    Given an existing fake entry
    When the owner replaces its value
    Then the new value reads back by length through the vault read path
    And the old value no longer reads back

  Scenario: Editing metadata goes through governed writers
    Given an existing fake entry
    When the owner changes its class
    Then the class helper validates the class against policy
    And the entries list shows the new class after a service restart
    When the owner changes its account or location
    Then the metadata store is updated through Worf's inventory writer

  Scenario: Delete needs confirmation and removes everything
    Given an existing fake entry
    When a delete arrives without confirmation
    Then nothing is deleted
    When the owner deletes it and confirms
    Then the value leaves the vault, the key leaves the registry,
      and any metadata entry for it is removed
    And a presence check no longer finds it

  Scenario: The import panel invokes the import script
    Given a fake Brave-format export file the owner produced
    When the owner runs the dry-run from the GUI
    Then the import script's counts-and-sites report is shown
    And the file is left in place and nothing is written to the vault

  Scenario: A disabled feature refuses its action
    Given the fill-on-desktop feature toggle
    When the owner turns it off
    Then the steward service refuses a fill with feature_disabled
      before the vault is opened
    When the owner turns it back on
    Then a fill dry-run succeeds again
    Given the register-at-use toggle off
    Then the GUI refuses an add with feature_disabled

  Scenario: Purity and cleanup
    Given the suite has run against the live desktop
    When the audit log, the GUI log, and the test output are inspected
    Then no fake test value appears in any of them
    And every fake entry the tests created has been removed
    And all feature toggles are left enabled

  Scenario: A TOTP seed is never shown and has no reveal
    Given a fake TOTP entry (seed class or _TOTP key)
    When the entries view loads
    Then the entry is listed with its class
    And its value cell shows no masked seed and offers no reveal action
    When a reveal is requested for the seed anyway
    Then the GUI refuses it before the vault is read

  Scenario: Get code shows the current code in the page only
    Given a fake TOTP entry
    When the owner clicks Get code
    Then the GUI asks the steward service for the totp_code action
    And the returned code is shown with its seconds-remaining
    And the code appears in no log and no file
    (While the totp_code action is not yet live, the service's refusal
    is passed through plainly and a mocked-action test covers the
    success shape.)

  Scenario: Export from Brave runs the guided export and shows progress
    Given the import panel
    When the owner clicks "Export from Brave"
    Then the GUI invokes the guided-export build (script or service action)
    And the page surfaces its states in order: waiting-for-authentication,
      file detected, imported and skipped counts, plaintext file destroyed
    And the GUI never touches the Windows credential prompt itself
    (While the guided-export build is not yet live, the GUI answers
    guided_export_unavailable and a stand-in script carries the flow
    coverage in the tests.)

  Scenario: Setup finished with the guided-export box checked runs it
    Given the first-run setup panel
    And the checkbox "Run the Brave passwords export when setup finishes
      (you will be asked for your Windows password once, by Brave)" checked
    When the owner finishes setup
    Then the guided export is invoked as the first run
    And the choice is persisted in the setup state

  Scenario: Setup finished with the box unchecked runs nothing
    Given the first-run setup panel with the checkbox left unchecked
      (its shipped default: opt-in, because the export ends in a Windows
      password prompt that must never arrive unchosen)
    When the owner finishes setup
    Then setup completes and the guided export is not invoked
    And the "Export from Brave" button remains available in the GUI

  Scenario: Authorized AIs are listed, approved, and revoked without any credential shown
    Given the authorized-clients store created by the MCP build
    When the Authorized AIs panel loads
    Then each AI client is listed with name, tier, status, issued date, and last used
    And no credential value appears anywhere in the panel or its payload
    When the owner approves a new AI with a name and a tier
    Then an active record is added to the store (its credential is issued
      from the token store by the MCP build, never through the GUI)
    When the owner revokes an AI
    Then its record shows revoked and the revocation is audited as metadata
    (While the MCP build has not created the store, the panel reports it
    as not live, approvals are refused plainly, and a seeded stand-in
    store carries the wiring coverage in the tests.)
