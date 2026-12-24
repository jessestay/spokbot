Feature: The Worf private-data gate (US-FW-206)
  Every piece of private data in Spokbot goes through Worf first.
  The gate classifies the data and decides what may happen to it,
  before any agent touches it, and audits every decision.

  Scenario: A crew credential use is allowed by reference
    Given a decision request from role "cmo" for reference "POSTIZ_LOCAL_TOKEN"
      of class "credentials" with action "use-credential" and a stated purpose
    When the gate decides
    Then the decision is "allow"
    And the audit record for the decision contains metadata only

  Scenario: Credentials never travel
    Given a decision request for class "credentials" with action "publish"
    When the gate decides
    Then the decision is "deny" for every role, including a claimed owner

  Scenario: Owner-only classes escalate
    Given a decision request from role "cmo" for class "banking" with action "read"
    When the gate decides
    Then the decision is "escalate"

  Scenario: Worf acts on owner-only data only under a flagged owner directive
    Given a decision request from role "worf" for class "banking" with action "read"
      and the owner-directive flag set
    When the gate decides
    Then the decision is "allow"
    And the audit record carries the flag

  Scenario: Unknown anything denies
    Given a decision request with an unknown role, class, or action
    When the gate decides
    Then the decision is "deny"

  Scenario: No purpose, no processing
    Given a decision request with an empty purpose
    When the gate decides
    Then the decision is "deny"

  Scenario: Private communications redact before leaving the crew
    Given a decision request for class "private-communications"
      with action "forward" to an external destination
    When the gate decides
    Then the decision is "redact" and the fields to strip are named

  Scenario: The gate's outputs are sealed
    Given a decision request carrying a planted secret value in its free-text fields
    When the gate decides and audits
    Then neither the decision nor the audit record contains the planted value

  Scenario: An unwritable audit denies
    Given the audit log cannot be written
    When the gate is asked to decide
    Then the decision is "deny" with the audit named as the cause
