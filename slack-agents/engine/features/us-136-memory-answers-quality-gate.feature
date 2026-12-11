Feature: A memory-backed answer passes the local quality gate (US-136)
  As a person working with the Spokbot crew in Slack, I want a
  Bot's answer drawn from the memory facts injected into its
  generation to count as a completed answer instead of being
  rejected for having no tool executions, so that a question
  about a taught fact can actually be answered.
  (Acceptance suite: engine/tests/memory-answer-gate.test.js)

  Scenario: A local memory-backed answer is allowed
    Given a local-route run with injected memory records and a
      non-empty text answer and no tool executions
    When the text-only answer decision is made
    Then the answer is allowed with reason memory_answer

  Scenario: A bare local answer is still rejected
    Given a local-route run with no tool executions and no
      injected memory records
    When the text-only answer decision is made
    Then the answer is rejected with reason no_result

  Scenario: Tool work is allowed as before
    Given a run that executed tool work
    When the text-only answer decision is made
    Then the answer is allowed with reason tool_work

  Scenario: The gate applies to local routes only
    Given a non-local route with no tool executions and no
      injected memory
    When the text-only answer decision is made
    Then the answer is allowed with reason not_local

  Scenario: Schema runs defer to the schema path
    Given a run carrying an output schema
    When the text-only answer decision is made
    Then the decision defers with reason schema

  Scenario: Empty text is never a memory answer
    Given empty answer text with injected memory records
    When the text-only answer decision is made
    Then the answer is not allowed and the reason is empty

  Scenario: A missing memory count counts as zero
    Given a local-route run whose memory record count is
      missing
    When the text-only answer decision is made
    Then the count is treated as zero and the answer is
      rejected with reason no_result
