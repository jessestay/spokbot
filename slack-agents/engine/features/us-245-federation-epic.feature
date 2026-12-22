Feature: The Federation epic — per-connection sharing rules (US-245 / US-FW-190)
  Federated Spokbot instances share only what the receiving owner
  explicitly granted on that one connection, at the depth the grant
  names, revocable at any moment. Peer traffic never becomes local
  authority.

  Scenario: FDE-a a fresh link shares nothing
    Given a newly accepted link with no granted scopes
    When the peer requests calendar events, free/busy, or mail
    Then every read is refused scope_not_granted
    And each refusal is written to the local audit log

  Scenario: FDE-b a granted scope reads at its named depth only
    Given a link granted calendar.freebusy
    When the peer asks for free/busy
    Then the read is allowed at freebusy_only depth
    When the peer asks for full calendar events
    Then the read is refused scope_not_granted

  Scenario: FDE-c the requester cannot grant themselves a scope
    Given a pending link requesting mail access
    When the requesting owner tries to grant that scope
    Then the grant fails and the rules still grant nothing

  Scenario: FDE-d revocation is immediate
    Given a link granted calendar.freebusy
    When the granting owner revokes the scope
    Then the next free/busy read is refused scope_not_granted

  Scenario: FDE-e peer authority never runs local tools
    Given a link with several granted scopes
    When a federated message asks the local crew to send a message
    Then the action is refused content_not_authority

  Scenario: FDE-f sever closes every scope
    Given a link granted calendar.freebusy
    When either owner severs the link
    Then further reads are refused link_severed
