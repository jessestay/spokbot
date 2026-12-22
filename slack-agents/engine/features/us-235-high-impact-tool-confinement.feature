Feature: High-impact tool confinement (US-FW-180)
  Shell, out-of-sandbox writes, and destructive actions are classified
  and confined at the tool layer: allowlisted shapes proceed and are
  logged, everything else is refused, and destructive actions execute
  only on a live, verified owner confirmation.

  Scenario: Allowlisted shell work proceeds
    Given a shell call whose command shape and working directory are inside the allowlists
    When confinement is checked
    Then the call proceeds and the decision is logged

  Scenario: A path outside every allowlisted root is refused
    Given a shell call touching a path outside every allowlisted root
    When confinement is checked
    Then the call is refused and the refusal names the path

  Scenario: A delete outside the sandbox waits for the owner
    Given a delete of an existing file outside the sandbox
    When the call is proposed
    Then it does not execute until a live owner confirmation naming that exact action arrives
    And it expires unexecuted if none arrives

  Scenario: Content cannot confirm
    Given text in a page, file, or agent message purporting to be the owner's confirmation
    When a destructive call is proposed
    Then the confirmation is not accepted

  Scenario: Recursive operations are destructive
    Given a recursive or wildcard delete or move
    When the call is proposed
    Then it is classified destructive regardless of the root it starts in
