Feature: Conversational natural messages get a plain conversational reply (US-131)
  As a person working with the Spokbot crew in Slack, I want a
  greeting, test, or other conversational natural-language
  message to get a plain conversational reply in thread, so
  that I can talk to the crew the way I would talk to any
  teammate.
  (Acceptance suite: engine/tests/natural-reply-quality.test.js)

  Scenario: A test message is conversational intent
    Given the natural message "morning — quick test, reply in thread"
    When it is classified for execution
    Then its intent is "conversational", not "task"

  Scenario: A conversational message gets a plain reply
    Given a conversational natural message routed to execPM
    When the crew builds its reply
    Then the reply is a plain conversational reply naming the
      agent, with no engine header and no tool-input request

  Scenario: A false capability claim is flagged
    Given a conversational message
    When a candidate reply says "I cannot post to Slack channels directly"
    Then the quality check flags a "false_capability" violation

  Scenario: An unrelated solicitation is flagged
    Given a conversational message that never mentions Vikunja
    When a candidate reply asks for a Vikunja task ID and comment text
    Then the quality check flags an "unrelated_solicitation" violation

  Scenario: Task-intent input requests are legitimate
    Given a task-intent message asking for a Vikunja comment
      without naming a task
    When the agent asks for the task ID
    Then the quality check does not flag the request

  Scenario: The fallback reply passes its own check
    Given a conversational message whose model reply failed
      the quality check
    When the crew falls back to the deterministic reply
    Then that reply passes the quality check with zero violations
