Feature: Directive intake and local-state integrity (US-FW-188)
  Only poller-signed, unaltered records dispatch as directives; forged
  records are quarantined unexecuted, and local state is permission-locked.

  Scenario: A genuine record dispatches
    Given a directive record written and signed by the poller
    When the engine's dispatch loop picks it up
    Then verification passes and the directive dispatches as today

  Scenario: A forged record is rejected
    Given a record placed in the intake directory without a valid signature
    When the dispatch loop reaches it
    Then the record is rejected and quarantined
    And an intake-integrity event is logged
    And nothing in the record is executed

  Scenario: An altered record is rejected
    Given a signed record whose contents were altered after signing
    When the dispatch loop verifies it
    Then verification fails and the record is quarantined unexecuted

  Scenario: The handshake token is locked down
    Given the workflow handshake token file
    When the engine starts
    Then the file is owner-only, rotated per start, and never logged

  Scenario: A writable state directory blocks intake
    Given a state or intake directory writable by other users
    When the engine starts
    Then intake is blocked with a loud operator-facing error
