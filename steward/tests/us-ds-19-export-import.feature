Feature: Worf imports a password export the owner produced himself (US-DS-19)
  Worf never extracts credentials from Brave, iCloud, or any other vault.
  The owner personally runs the vault's own built-in export (gated by his
  in-person Windows authentication). Worf starts from that file.

  Scenario: Dry run reports counts and sites only
    Given a Brave-format export with 3 valid entries
    When the import runs in dry-run mode
    Then it reports 3 importable entries and their site names
    And no password value or bulk username list appears in the output
    And nothing is written to the vault

  Scenario: Apple format is auto-detected
    Given an Apple Passwords-format export with a password entry
    When the import runs
    Then the format is detected from the header row
    And the entry is stored under its derived key

  Scenario: Unknown format is rejected and the file is kept
    Given a CSV whose header matches no supported format
    When the import runs
    Then it stops with an unknown-format error
    And nothing is imported
    And the source file is left in place

  Scenario: Successful import registers and proves every new key
    Given a Brave-format export with 3 valid entries
    When the import runs
    Then each value is stored through the vault's own write path
    And the registry is rebuilt and the Worf service restarted
    And a presence_check returns present:true for every new key
    And the source file is overwritten and deleted
    And an audit line records format, counts, and file-destroyed with no values

  Scenario: Existing keys are never overwritten
    Given one entry whose derived key already exists in the vault
    When the import runs
    Then that entry is counted as skipped
    And the pre-existing value is unchanged

  Scenario: A duplicate row inside one file imports once
    Given an export containing the same row twice
    When the import runs
    Then the entry is imported once and skipped once

  Scenario: Quoted fields with commas parse exactly
    Given an entry whose password contains a comma and a quote
    When the import runs
    Then the stored value matches the file exactly

  Scenario: Malformed rows are skipped, valid rows still import
    Given an export with one row missing its password and one valid row
    When the import runs
    Then the malformed row is counted as malformed
    And the valid row is imported

  Scenario: Several usernames for one site get distinct keys
    Given an export with two usernames for the same site
    When the import runs
    Then the first takes the plain site key
    And the second takes the username-suffixed key

  Scenario: Re-importing the same file skips everything
    Given a file that was already imported once
    When the import runs again on a fresh copy of the same file
    Then every entry is counted as skipped
    And no value in the vault changes
