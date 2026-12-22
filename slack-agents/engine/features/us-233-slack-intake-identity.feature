Feature: Slack intake identity (US-FW-178)
  Directive authority is minted only from a verified Slack user identity
  matching the operator-configured owner.

  Scenario: The owner tasks the crew
    Given a channel message posted by the configured owner user ID
    When intake classifies it
    Then it is claimed as a directive with the owner's authority

  Scenario: Another human posts in a crew channel
    Given a channel message posted by any other human user
    When intake classifies it
    Then it is not claimed as a directive
    And it is never wrapped as a from-Human directive

  Scenario: A spoofed CEO header
    Given a message whose text carries a from-CEO delegation header
    And whose verified posting user is not the owner
    When intake processes it
    Then the header confers no CEO authority
    And a header-spoof event is logged loudly

  Scenario: Crew sub-delegation still works
    Given a crew-authored sub-delegation verified by the US-FW-081 proofs
    When intake processes it
    Then the delegation proceeds

  Scenario: Unknown identity fails closed
    Given a message whose poster identity cannot be determined
    When intake classifies it
    Then it is treated as other_human at best, never as owner
