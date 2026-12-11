Feature: A user can inspect what a Bot remembers (US-143)
  As a person working with the Spokbot crew in Slack, I want to
  ask a Bot what it remembers about me and see that Bot's dated
  work log, so that I can verify what the crew has actually
  learned about me.
  (Acceptance suite: engine/tests/memory-inspection.test.js)

  Scenario: A what-do-you-remember ask is classified as facts
    Given a message asking what a Bot remembers about the user
    When the inspection classification is made
    Then the request is classified facts, and an ordinary task
      message is classified as no inspection request

  Scenario: A work-log ask is classified, and a combined ask is both
    Given a message asking for a Bot's dated work log, and a
      message asking for both remembered facts and the work log
    When the inspection classification is made
    Then the first is classified worklog and the second both

  Scenario: An inspection shows own and shared facts with provenance
    Given a Bot with active facts in its own scope and in the
      shared scope
    When a memory inspection is built for that Bot
    Then each record is scope-marked own or shared and carries
      its fact, creation date, and source, and the text names
      each fact with its scope, date, and source

  Scenario: Another Bot's private facts are never inspected
    Given another Bot holds a per-agent fact on the same subject
    When a memory inspection is built for the first Bot
    Then the other Bot's fact appears in neither the records
      nor the formatted text

  Scenario: Superseded facts are not what the Bot remembers
    Given a fact that was superseded by a newer version
    When a memory inspection is built
    Then only the current version appears in the facts view

  Scenario: The work log is dated and newest first
    Given a Bot with several dated records
    When its work log is built
    Then the entries are ordered newest first and each entry
      carries its date, fact, and source

  Scenario: Superseded records still appear in the work log
    Given a superseded record in a Bot's own scope
    When its work log is built
    Then that record appears as an entry marked superseded

  Scenario: Empty memory is reported honestly
    Given a Bot whose memory store is empty
    When a memory inspection and a work log are built
    Then both return nothing and their text states plainly
      that nothing is remembered yet

  Scenario: A missing store or agent is a caller error
    Given a build call with no store or no agent id
    When a memory inspection is built
    Then the call fails with a TypeError
