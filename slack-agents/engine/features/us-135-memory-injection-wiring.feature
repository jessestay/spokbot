Feature: Recalled memory is wired into live agent generation (US-135)
  As a person working with the Spokbot crew in Slack, I want each
  Bot's generation to actually receive its own recalled memory
  plus the shared user facts, and to store what it learns when
  a task completes, so that a fact I teach one Bot is visibly
  known to another Bot in its replies.
  (Acceptance suite: engine/tests/memory-injection-wiring.test.js)

  Scenario: Own and shared facts are injected together
    Given the CTO's own fact and a shared user fact for the subject
    When the CTO builds its memory injection
    Then the injection contains both facts and is marked
      reference-data-only

  Scenario: Another Bot's per-agent memory is never injected
    Given a fact stored only in the CMO's per-agent scope
    When the CTO builds its memory injection
    Then that fact is not in the injection

  Scenario: No memory means no block
    Given no recalled facts for a Bot and subject
    When the Bot builds its memory injection and appends it
    Then the injection is empty and the generation context is
      unchanged

  Scenario: A non-empty injection is appended after the context
    Given a generation context and a non-empty injection
    When the injection is appended
    Then the result contains the original context followed by
      the injection block

  Scenario: Task completion stores own and shared facts separately
    Given a completed task whose extractor returns an ordinary
      candidate and a candidate marked shared
    When the task's memory is recorded
    Then the ordinary candidate is in the completing Bot's own
      scope and the shared candidate is in the shared scope

  Scenario: A shared fact recorded by one Bot reaches another Bot
    Given a shared candidate recorded by the CTO on completion
    When the CMO builds its memory injection for the same subject
    Then the shared fact appears in the CMO's injection

  Scenario: Extractor failures are loud
    Given an extractor that throws
    When a completed task's memory is recorded
    Then the failure surfaces to the caller

  Scenario: The default subject agrees between record and recall
    Given callers that omit the subject
    When a fact is recorded and later injected
    Then the recorded fact is found by the injection
