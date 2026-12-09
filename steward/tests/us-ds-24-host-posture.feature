Feature: Worf, security officer of its ship (US-DS-24)
  Worf stands watch over the security posture of any machine it is
  installed on and reports findings. It remediates nothing.

  Scenario: A full posture run returns one result per check
    Given Worf is installed on a host
    When the posture check runs
    Then the receipt names the machine
    And it carries a result for OS updates, firewall, disk encryption,
      endpoint protection, local accounts, listening ports, vault
      integrity, audit purity, auth-failure review, and vault backup
    And each result is pass, warn, fail, or unknown with one line of
      evidence
    And the receipt carries an overall verdict

  Scenario: An unreadable check reports unknown, never a guess
    Given a check whose state cannot be read
    When the posture check runs
    Then that check reports unknown with the reason
    And the overall verdict is never better than warn

  Scenario: The report contains no vault value
    Given the vault holds credentials, seeds, and identity strings
    When the posture report is produced
    Then the report is scanned against every vault value in memory
    And no vault value appears anywhere in the report
    And a match would fail the run closed instead of returning it

  Scenario: The accounts check reports counts, never names
    Given local accounts exist on the host
    When the accounts check reports
    Then it reports enabled count, administrator count, and whether
      the guest account is enabled
    And it never reports an account name

  Scenario: An unexpected listener is a finding, an expected one is not
    Given the expected listening-port set for the ship
    When a process listens on a port outside the set
    Then the ports check is warn and names the port and the process
    And a listener inside the set raises no finding

  Scenario: Blocked decisions are reviewed from the audit log
    Given Worf's audit log holds blocked decisions
    When the auth-failure review runs
    Then it reports the blocked count for the last 7 days by reason
      class
    And a count above the spike threshold marks the check warn

  Scenario: The run audits itself, metadata only
    Given the posture check completes
    When its receipt is written
    Then exactly one audit line records the run with the overall
      verdict and per-check tallies
    And the audit line contains no vault value

  Scenario: The check changes nothing on the host
    Given a finding such as a pending update or encryption off
    When the posture check runs
    Then nothing on the host is changed by the check itself
    And remediation waits for a separate order
