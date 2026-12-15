Feature: Re-execution genuine attempt (US-168 / US-FW-088)
  Scenario: A memory-backed text-only answer cannot finalize an action run
    Given an evidence-required run on a local route with injected memory records and no executed tool work
    When its text-only answer is judged
    Then it is not allowed and the reason is evidence_required
  Scenario: An action run that executed tool work may finalize on its answer
    Given an evidence-required run that executed tool work
    When its final text answer is judged
    Then it is allowed and the reason is tool_work
  Scenario: A recall run keeps the memory-answer path
    Given a run that is not evidence-required, on a local route with injected memory records and no executed tool work
    When its text-only answer is judged
    Then it is allowed and the reason is memory_answer
  Scenario: Empty and schema decisions still win under an evidence requirement
    Given an evidence-required run with empty text, and another carrying an output schema
    When each answer is judged
    Then the reasons are empty and schema respectively
  Scenario: An evidence-free terminal checkpoint with no recorded tool work restarts clean
    Given a done checkpoint with a recorded response and no recorded tool results
    When its re-execution is planned
    Then the plan is restart-clean
  Scenario: An evidence-free terminal checkpoint with failed tool work resumes its history
    Given a done checkpoint with a recorded response and only failed tool results
    When its re-execution is planned
    Then the plan is resume-history
  Scenario: Evidence-backed, outcome-less, and non-terminal checkpoints keep their plans
    Given an evidence-backed terminal checkpoint, a terminal checkpoint with no recorded outcome, and a running checkpoint
    When each re-execution is planned
    Then the plans are return-outcome, fail, and not-terminal respectively
  Scenario: Planning never mutates the checkpoint
    Given a terminal checkpoint with a recorded response and tool results
    When its re-execution is planned
    Then the original checkpoint is unchanged
