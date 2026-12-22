Feature: Federation v1 slice — mutual-consent link and shared space (US-246 / US-FW-191)
  Two owners' self-hosted Spokbot crews link only by mutual consent
  and exchange messages and task proposals in a shared space. The
  slice grants no data scopes, peer traffic is untrusted content, and
  either owner can sever instantly.

  Scenario: FD-a a link request starts pending
    Given owner A requests a link to instance B
    When the request is created
    Then the link status is pending
    And a message posted to the space is refused link_not_active

  Scenario: FD-b only the receiving owner can accept
    Given a pending link from A to B
    When A tries to accept their own request
    Then the accept fails and the link stays pending
    When B's owner accepts
    Then the link is active

  Scenario: FD-c a declined link never activates
    Given a pending link from A to B
    When B's owner declines
    Then the link is declined and no space traffic is delivered

  Scenario: FD-d an active link delivers signed messages
    Given an active link between A and B
    When a properly signed message is posted to the space
    Then it is delivered

  Scenario: FD-e a forged envelope is refused
    Given an active link between A and B
    When a message arrives with an invalid signature
    Then verification fails and the message is refused bad_signature

  Scenario: FD-f peer traffic is untrusted content
    Given any federated message or task proposal
    When the local crew classifies its instruction source
    Then the classification is agent_output, never an owner directive

  Scenario: FD-g either owner can sever instantly
    Given an active link between A and B
    When either owner severs the link
    Then the link is severed and later traffic is refused link_severed

  Scenario: FD-h the slice grants no data scopes
    Given a link request asking for a calendar scope
    When the request is created in the v1 slice
    Then it fails with scope_not_available_in_slice and grants nothing

  Scenario: FD-i federation is off by default
    Given an instance with federation disabled
    When a link request arrives
    Then it is refused federation_disabled
