Feature: Log hygiene — no vault value in any log (US-DS-28)

  Jesse's rule (Dec 8, 2026): none of his personal information — identity
  strings like usernames and email addresses included, not only secrets —
  may appear in logs or public output. The audit-purity standard treats
  ANY vault value found in a log as a leak.

  Scenario: Worf's own logs are strictly clean
    Given the Worf audit log and server log on the desktop
    When US-DS-03 scans both logs for every current vault value
    Then zero values are found
    And the only exclusion applied is a value identical to a key name

  Scenario: A build record quoting account identifiers is scrubbed
    Given a record file under the logs folder that quotes a registration
      read-back containing a registered entry's account identifier
    When the log-hygiene cleanup runs
    Then the value is replaced in place with its bracketed key name
    And a follow-up scan finds zero occurrences of the value

  Scenario: Shell and troubleshooting logs are scrubbed
    Given a shell history or troubleshooting log containing a vault value
    When the log-hygiene cleanup runs
    Then the value is redacted in place and a re-scan finds zero

  Scenario: Owner receipts may carry registered account metadata
    Given the test suite calls list_inventory with the owner token
    And the response returns a registered entry whose account identifier
      coincides with a vault value
    When US-DS-03 scans the captured receipts
    Then that value is counted as a registered-account exclusion
    And the exclusion count is reported in the test detail

  Scenario: The receipts exclusion is narrow
    Given a vault value that is not any registered entry's account
      identifier
    When that value appears in a receipt-shaped string
    Then US-DS-03 counts it as a leak and fails

  Scenario: Functional stores are not logs
    Given the encrypted vault, the encrypted inventory stores, stack.env,
      and git config or credential stores
    When the log-hygiene cleanup runs
    Then none of them are altered
