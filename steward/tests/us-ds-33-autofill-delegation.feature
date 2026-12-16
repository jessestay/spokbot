Feature: Worf signs a crew agent in by browser autofill delegation (US-DS-33)
  For a website login whose home is the browser, Worf directs the
  browser to the login page and lets the browser's own native default
  autofill enter the credential. Worf never reads, types, stores, or
  transmits the value, and the flow is identical whatever browser the
  owner runs - Worf names no browser and opens no browser database.

  Scenario: A browser-homed login signs in by autofill
    Given a registered key whose registry home is the browser
    And an owner-tier browser_signin request naming the key and its login page
    When the browser reports the signed-in state after autofill had its window
    Then the receipt is done
    And the audit line records the key name, the action, and the outcome only

  Scenario: Worf never touches the value
    Given a browser_signin request has run to any outcome
    When the receipt, the audit log, and every file Worf wrote are inspected
    Then no password, substring of a password, or credential value appears in any of them

  Scenario: A crew-tier caller is refused
    Given a crew-tier browser_signin request
    When policy evaluates it
    Then it is blocked with reason owner_required before any navigation is directed

  Scenario: A key homed somewhere else is not delegated to the browser
    Given a registered key whose registry home is the OS vault
    When a browser_signin request names that key
    Then it is blocked with reason wrong_home
    And no navigation is directed
