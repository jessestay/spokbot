Feature: Worf imports one-time-code seeds from an official export and generates codes (US-DS-22)
  Jesse's direction (Dec 8, 2026): "I'd like Worf to be able to do the
  one time codes as well if they're in the export." The seeds arrive the
  same way passwords do - inside a vault export the owner personally
  produced. Worf stores each seed as its own vault entry and generates
  the current code on request. A seed is a value: never printed, never
  logged, never overwritten. A generated code is returned only to the
  caller that asked for it and is never logged.

  Scenario: A TOTP-only row imports as a valid entry
    Given an Apple-format export row with an OTPAuth value and no password
    When the import runs
    Then the seed is stored under the derived <LABEL>_TOTP key
    And the key is registered under the totp class
    And a presence_check returns present:true for the key
    And the row is not counted as malformed

  Scenario: A row with both a password and an OTPAuth imports both
    Given an Apple-format export row with a password and an OTPAuth value
    When the import runs
    Then the password is stored under its <LABEL>_PASSWORD key
    And the seed is stored under its <LABEL>_TOTP key

  Scenario: A raw base32 secret is accepted with defaults
    Given an OTPAuth value that is a raw base32 secret, not a URI
    When the import runs
    Then the seed is stored with 6 digits, a 30-second period, and SHA1

  Scenario: URI parameters are honored
    Given an otpauth URI with digits=8, period=30, and algorithm=SHA1
    When the import runs and a code is generated for a fixed time
    Then the code matches the RFC 6238 test vector for that time

  Scenario: An unparseable OTPAuth is rejected, the password still imports
    Given an export row with a valid password and a garbage OTPAuth value
    When the import runs
    Then the password entry is imported
    And the one-time-code entry is counted in totp_malformed

  Scenario: An existing TOTP key is never overwritten
    Given a TOTP key that already exists in the vault
    When the same export is imported again from a fresh copy
    Then the entry is counted in totp_skipped
    And the stored seed is unchanged

  Scenario: Code generation returns only the code and its window
    Given an imported TOTP key
    When a caller with a valid Worf token runs totp_code for that key
    Then the response carries the current code and seconds_remaining
    And the seed appears nowhere in the response

  Scenario: Code generation against the RFC 6238 vectors
    Given the RFC 6238 reference seed and a fixed timestamp
    When a code is computed at 6 and at 8 digits
    Then both match the published RFC 6238 values for that timestamp

  Scenario: A password key cannot produce a code
    Given a registered password key
    When a caller runs totp_code for that key
    Then the request is refused with a blocked receipt
    And no code is generated

  Scenario: An unregistered key cannot produce a code
    Given a key name that is not in the registry
    When a caller runs totp_code for that key
    Then the request is refused with a blocked receipt

  Scenario: The audit log records generations without values
    Given a totp_code generation for an imported key
    When the audit log is inspected
    Then it records the action and the key name
    And it contains neither the seed nor the generated code
