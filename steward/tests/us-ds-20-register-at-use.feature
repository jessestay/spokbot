Feature: Worf registers a credential at the moment of use (US-DS-20)
  When the owner personally enters a credential on the desktop, the
  capture tool registers that one credential with Worf in the same run —
  the pattern proven by Register-WorfWyze in wyze-capture.ps1 (Dec 8, 2026).

  Scenario: A freshly saved credential becomes fillable
    Given a credential has just been saved into the vault by a capture tool
    When the registration step runs
    Then the registry is rebuilt from the vault's key names
    And the new key appears in the registry under the logins class
    And the Worf service is restarted
    And a presence_check for the new key returns present:true

  Scenario: Registration output carries names and classes only
    Given the registration step has run
    When its console output and the audit log are inspected
    Then they contain the key name and its class
    And no value, substring of a value, or Worf-returned value length

  Scenario: A registration failure is not a save failure
    Given the registry rebuild fails during registration
    When the step ends
    Then the credential stays saved in the vault
    And the failure is reported as a registration failure
    And the Worf service is restarted on a best-effort basis

  Scenario: Registration is idempotent
    Given a credential whose key is already registered
    When the registration step runs again
    Then the key stays registered
    And the presence proof still passes
    And no stored value changes
