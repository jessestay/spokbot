Feature: MCP server admission and supply-chain integrity (US-FW-182)
  Every MCP server is operator-admitted with a pinned source, and
  unlisted, repointed, drifted, or tampered servers are refused at
  client build.

  Scenario: An admitted server connects
    Given a server in grants and admitted in the registry with a matching pin
    When the MCP client builds
    Then the server connects and its tools are offered to granted roles

  Scenario: A grants entry alone never admits
    Given a server listed in grants but absent from the admission registry
    When the MCP client builds
    Then the server is refused and the refusal is logged
    And the crew's other admitted servers are unaffected

  Scenario: Version drift is refused
    Given a server whose installed version differs from its registry pin
    When the client builds
    Then the server is refused with a version-mismatch reason

  Scenario: A repointed endpoint is refused
    Given a URL server whose origin differs from its admitted origin
    When the client builds
    Then the server is refused with an origin-mismatch reason

  Scenario: Tampering after admission is caught
    Given a server that passed admission whose installed files changed afterward
    When the next client build runs its integrity check
    Then the server is refused until re-admitted
