Feature: A revocable scoped token beats the account password (US-DS-36)
  Where a service offers a revocable, scoped token, the token is the
  credential Worf's registry points at and the tooling uses. The
  account password's only remaining job is the owner's own sign-in at
  the service itself.

  Scenario: A service with a token option is registered as token-homed
    Given a service that offers revocable scoped tokens
    When its credential is registered
    Then the registry home for the key is token
    And the location descriptor names the token and its scope

  Scenario: A browser delegation is refused for a token-homed key
    Given a registered key whose registry home is token
    When a browser_signin request names that key
    Then it is blocked with reason wrong_home

  Scenario: A revoked token is a flag, not a fallback
    Given a token-homed key whose token the service reports revoked
    When the rejection is reported to Worf
    Then the registry entry is flagged
    And Worf does not fall back to the account password, which it does not hold for use
