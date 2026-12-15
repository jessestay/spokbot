Feature: An explicitly ordered sub-delegation actually executes (US-132)
  As a person directing the Spokbot crew in Slack, I want a
  directive that explicitly orders one Bot to delegate a
  sub-check to another Bot to actually run that sub-delegation
  and fold the real result into the reply, so that bot-to-bot
  handoffs happen instead of the first Bot doing the work
  itself and crediting the other Bot.
  (Acceptance suite: engine/tests/sub-delegation-execution.test.js)

  Scenario: The Gate 2 #7 order is extracted
    Given the directive request "Delegate a sub-check to the Researcher: ask them to confirm the title of https://spokbot.org. Fold their answer into your reply here, naming who provided it."
    When the explicit delegation is extracted before generation
    Then the target is the Researcher (cro) and the sub-task
      asks for the title of https://spokbot.org to be confirmed

  Scenario: The built message is accepted by the receiving Bot
    Given an extracted delegation from the CTO to the Researcher
    When the sub-delegation message is built
    Then it parses for cro through the shared delegation-header
      parser and for no other agent

  Scenario: The delegation executes before the reply
    Given an explicit delegation order handled by the CTO
    When the handler runs the explicit delegation
    Then the relay is called once with a message addressed to
      the Researcher, and the completed sub-result is returned
      for the reply to fold in

  Scenario: A mere mention is not a delegation
    Given a directive request that mentions the Researcher
      while ordering the CTO itself to fetch a page
    When the explicit delegation is extracted
    Then no delegation is extracted and the relay is never called

  Scenario: An uncompleted handoff is reported honestly
    Given an explicit delegation order
    When the relay returns no completed sub-result
    Then the outcome reports the delegation as attempted with
      zero sub-results, so the reply cannot credit the other Bot

  Scenario: No self-delegation
    Given a directive request addressed to the Researcher that
      says to ask the Researcher to confirm a title
    When the explicit delegation is extracted for the Researcher
    Then no delegation is extracted
