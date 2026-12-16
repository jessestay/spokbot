Feature: Non-browser secrets live in the operating system's vault (US-DS-35)
  A secret no browser can hold - a Wi-Fi password, a device
  credential - lives in the operating system's credential vault
  (Windows Credential Manager, macOS Keychain, Linux Secret Service),
  behind one Worf abstraction. Desktop tooling fetches it by name at
  the moment of use, in process, on the machine. No Worf surface
  returns the value to a caller.

  Scenario: Presence is answerable without the value
    Given a registered key whose registry home is the OS vault
    When an os_vault_presence request names the key
    Then the receipt reports present true or false
    And the value appears in no receipt, log, or file

  Scenario: A platform without a route fails closed
    Given the steward runs on a platform whose OS-vault route is not implemented
    When an os_vault_presence request names a key
    Then the receipt is blocked with reason os_vault_unsupported
    And no fallback to a Worf-owned store is attempted

  Scenario: Fetch-by-name is a local library act, not a surface
    Given desktop tooling on the owner's machine needs a non-browser secret
    When it calls the OS-vault library by name in process
    Then it receives the value in process only
    And the Worf request API offers no action that returns it
