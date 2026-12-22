Feature: Egress classification control (US-FW-183)
  Every outbound send passes one classification that checks content
  class, role-surface grant, and directive scope before anything leaves.

  Scenario: A secret in outbound content refuses the send
    Given outbound content containing a secret value
    When egress is classified for any surface
    Then the send is refused, logged, and surfaced to the owner

  Scenario: Private data classes never leave externally
    Given outbound content carrying the owner's financial detail
    When the target surface is external
    Then the send is refused regardless of the proposing role

  Scenario: A role without a surface grant is refused
    Given a role with no egress grant for a surface
    When it proposes a send to that surface
    Then the send is refused with a role-surface reason

  Scenario: Ordinary in-scope publishing proceeds
    Given a granted role sending in-scope content on a granted surface
    When egress is classified
    Then the send proceeds exactly as today

  Scenario: A block cannot be routed around
    Given a blocked send
    When the same content is re-proposed through a different surface in the same run
    Then it is refused again
