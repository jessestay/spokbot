Feature: Worf MCP interface with per-client authorization (US-DS-25)
  Worf is the hands, never the window: an owner-approved AI client hands
  Worf an operation over MCP (stdio); Worf performs it locally and
  returns outcomes and metadata only. Every client holds its own issued
  credential on the owner's allowlist, revocable at any time.

  Scenario: Handshake and tool list
    Given an MCP client connected to the server over stdio
    When it sends initialize and tools/list
    Then the handshake succeeds
    And the tool list is exactly the twelve worf_ tools of US-DS-25
    And there is no worf_totp_code tool

  Scenario: No unauthenticated access
    Given a server started with no credential configured
    When any tool is called
    Then the call is refused with an unauthenticated error
    And nothing else happens

  Scenario: Wrong credential refused
    Given a server started with an unknown credential
    When worf_presence_check is called
    Then the call is refused with an unauthenticated error

  Scenario: Metadata tier accepts a crew credential
    Given a crew-tier credential
    When worf_health, worf_list_keys, worf_presence_check,
      worf_feature_toggles and worf_list_clients are called
    Then each call succeeds with metadata only

  Scenario: Crew credential refused on owner-tier tools
    Given a crew-tier credential
    When worf_fill, worf_fill_totp, worf_import, worf_guided_export,
      worf_feature_toggle_set, worf_register_client or
      worf_revoke_client is called
    Then the call is refused with owner_tier_required
    And the operation does not run

  Scenario: Owner credential passes on owner-tier tools
    Given an owner-tier credential
    When worf_fill and worf_fill_totp are called with the dry-run target
    Then each returns a done receipt
    And the fill_totp receipt carries seconds_remaining and no code

  Scenario: No-see - no value or code in any response
    Given real (fake) test keys in the vault: a password key and a TOTP key
    When every MCP tool is driven against them with an owner credential
    Then no response contains the stored password value
    And no response contains the stored TOTP seed
    And no response contains the current generated one-time code

  Scenario: Register a client - credential issued exactly once
    Given an owner-tier credential
    When worf_register_client is called with a name and the crew tier
    Then the receipt carries the new client id and its credential, once
    And worf_list_clients shows the client with name, tier and timestamps
    And the list output does not contain the credential

  Scenario: A registered client can call, and is named in the audit
    Given a client registered at the crew tier
    When that client calls worf_presence_check with its own credential
    Then the call succeeds
    And the steward audit log names the client id as the requester
    And the client's last_used_at is updated

  Scenario: Revoked client is refused
    Given a registered client whose credential worked
    When the owner revokes it with worf_revoke_client
    Then its next call is refused with an unauthenticated error
    And revoking an unknown client id is refused client_not_found

  Scenario: Steward enforces the tier itself
    Given a crew credential presented directly to the steward
    When fill_totp, register_client or revoke_client is requested
    Then the steward refuses with owner_required

  Scenario: Lockout after repeated authentication failures
    Given a server started with a wrong credential
    When authentication fails five times in a row
    Then further calls are refused with locked_out
    And the wrong credential appears in no server output, audit line,
      or log file

  Scenario: Import and toggles through MCP
    Given an owner-tier credential
    When worf_import runs a dry-run on a fixture export file
    Then the response carries counts only
    And when worf_feature_toggle_set turns fill_on_desktop off and back on
    Then a fill while off is refused feature_disabled at the steward
