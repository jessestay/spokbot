Feature: Natural-language messages are acknowledged and routed without engine headers (US-130)
  As a person working with the Spokbot crew in Slack, I want my
  plain natural-language messages in a crew channel to be
  acknowledged and routed to an agent without using internal
  engine header syntax, so that I can talk to the crew the way
  I would talk to any teammate.
  (Acceptance suite: engine/tests/natural-language-intake.test.js)

  Scenario: A plain message becomes durable work
    Given a human posts "morning — quick test, reply in thread"
      in a watched crew channel with no engine header
    When the scanner runs its next cycle
    Then the message is registered as intake work of kind
      "natural", routed to the channel's default agent, with
      the original text preserved verbatim

  Scenario: Every natural message gets an acknowledgement
    Given a registered natural message
    When the routed agent picks it up
    Then a threaded acknowledgement naming that agent is posted
      in reply to the original message, even for a greeting

  Scenario: Header directives are never double-registered
    Given a message carrying a parseable "[from: CEO → CTO]"
      header
    When natural intake classifies it
    Then it is left to the existing directive path and is not
      registered again as natural work

  Scenario: The crew never routes its own output
    Given a message authored by the crew bot, or an empty
      message
    When natural intake classifies it
    Then it is ignored — no acknowledgement, no registration

  Scenario: A channel with no default routes to triage
    Given a watched channel with no configured default agent
    When a natural message arrives there
    Then it routes to execPM for triage instead of being dropped

  Scenario: An unroutable natural message leaves a trace
    Given a natural message for which no agent can be resolved
    When the scanner runs
    Then a durable dead-letter trace with reason
      "natural_unroutable" is recorded — never a silent skip
