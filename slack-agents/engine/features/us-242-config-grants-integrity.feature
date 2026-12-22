Feature: Config and grants integrity (US-FW-187)
  Permission-bearing configuration is sealed and verified at every load;
  the crew cannot rewrite its own permissions.

  Scenario: Untouched configuration runs at full authority
    Given a sealed configuration that matches its seal
    When the engine starts or reloads grants
    Then verification passes and the crew runs with its configured authority

  Scenario: An edited grants file restricts the engine
    Given a grants file edited outside an operator config change
    When the engine next loads it
    Then seal verification fails
    And the engine enters the restricted state with no state-changing, send, or shell tools
    And the operator is alerted naming the grants file

  Scenario: A deleted grants file is a failure, not a default
    Given a grants file that has been deleted
    When the engine loads configuration
    Then the restricted state applies and the operator is alerted

  Scenario: Crew writes to sealed paths are refused
    Given any crew tool attempting to write to a sealed configuration path
    When the write is proposed
    Then the tool layer refuses it and logs the attempt, for every role

  Scenario: A legitimate operator change updates files and seal together
    Given an operator applying a configuration change through the operator path
    When it is applied
    Then files and seal update together and the change is recorded
