Feature: Delegated sign-in stops instead of improvising (US-DS-34)
  A delegated sign-in that cannot complete through the browser's own
  autofill stops for the owner. Worf never falls back to a stored copy
  of its own, never types a value from any other source, and names the
  reason it stopped.

  Scenario: The browser has nothing saved for the site
    Given a registered key whose registry home is the browser
    When the browser reports it holds no saved login for the page
    Then the receipt is needs-you with reason no_saved_login
    And Worf attempts no fill from any store of its own

  Scenario: Autofill stalls on a locked browser vault
    Given a delegated sign-in in progress
    When the browser reports its password vault is locked
    Then the receipt is needs-you with reason autofill_locked
    And the flow stops for the owner

  Scenario: Autofill does not complete
    Given a delegated sign-in in progress
    When the browser still shows the login form after the autofill window
    Then the receipt is needs-you with reason autofill_stalled
    And the flow stops for the owner

  Scenario: A flagged credential is not delegated
    Given a registered key carrying an uncleared rejection flag
    When a browser_signin request names that key
    Then it is blocked with reason credential_flagged
    And no navigation is directed
