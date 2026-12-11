Feature: A user can reach the crew by direct message (US-147)
  As a person working with the Spokbot crew in Slack, I want to
  send a Bot a direct message and have it acknowledged and
  routed the same way a channel message is, so that I can work
  with the crew where I already chat.
  (Acceptance suite: engine/tests/dm-intake.test.js)

  Scenario: Only DM ids classify as DM channels
    Given a Slack channel id, a group id, a DM id, and a
      non-string
    When DM classification is made
    Then only the DM id is classified as a DM channel

  Scenario: Discovery returns the DM conversations that exist
    Given a Slack client whose conversation list includes DM
      and group-DM conversations alongside ordinary channels
    When DM discovery runs
    Then it returns exactly the DM conversation ids and no
      error

  Scenario: Discovery failure is reported, never thrown
    Given a Slack client whose conversation list call fails
    When DM discovery runs
    Then it returns an empty channel list and the failure as
      an error value, and it does not throw

  Scenario: The scan list merges channels and DMs without drift
    Given the configured channel list and a discovered DM list
      that repeats a channel and includes an invalid id
    When the scan list is merged
    Then the configured channels stay first in order, each DM
      channel is appended once, and no duplicate or invalid
      entry remains

  Scenario: The Bot's own DM output is never intaken
    Given a DM message authored by the Bot itself
    When the message is routed
    Then it is classified as ignored with the reason
      bot_authored

  Scenario: A header directive in a DM routes through the delegation table
    Given a DM message carrying a header addressed to the
      Lawyer
    When the message is routed
    Then it is classified as a directive for the lawyer agent
      id

  Scenario: An unknown header target in a DM leaves a traceable classification
    Given a DM message carrying a header that names no agent
      in the roster
    When the message is routed
    Then it is classified as unknown_target carrying the named
      target

  Scenario: A plain-language DM goes to triage
    Given a plain-language DM message with no header
    When the message is routed
    Then it is classified as natural work for execPM triage

  Scenario: DM routing never claims channel traffic
    Given a message from an ordinary channel
    When DM routing is asked to classify it
    Then it returns null
