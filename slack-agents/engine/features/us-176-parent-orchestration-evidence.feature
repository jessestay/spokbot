Feature: US-176 — A coordinating parent's generation and checkpoint count the sub-work it already executed
  US-FW-096 (Gate 3, R-CEO-2 re-run 17): the parent Exec PM run
  dead-lettered FINAL as no_result after 6 attempts even though its
  decomposition executed — the cmo and cco sub-run checkpoints carry
  the successful tool work (fileWrite ok, vikunjaComment ok) while
  the parent's own checkpoint carries one failed webFetch only, so
  the generation gate and the terminal assessment both judged the
  parent evidence-free on every retry.

  Scenario: Completed sub-results' successful tool work counts as orchestration evidence
    Given completed sub-results whose recorded tool work contains successful executions
    When the sub-results' evidence is counted
    Then the count equals the number of successful executions across them

  Scenario: Prose, failed, and incomplete sub-results count nothing
    Given sub-results that are incomplete, failed, or carry no successful execution
    When their evidence is counted
    Then the count is zero

  Scenario: An orchestrating parent's assembling text is allowed by the gate
    Given an evidence-required local-route run with no own tool work and a positive orchestration evidence count
    When its text-only final answer is judged
    Then it is allowed with reason "orchestration_work"

  Scenario: No orchestration evidence keeps the evidence-required rejection
    Given an evidence-required run with an orchestration evidence count of zero or missing
    When its text-only answer is judged
    Then it is rejected as "evidence_required", exactly as US-168 requires

  Scenario: Empty and schema decisions still win over orchestration evidence
    Given a text-only answer that is empty, or a run carrying an output schema, with a positive orchestration evidence count
    When the answer is judged
    Then the "empty" and "schema" decisions still win

  Scenario: The re-run 17 parent checkpoint shape is evidence-backed
    Given a terminal parent checkpoint with failed-only own tool results and a positive recorded orchestration evidence count
    When the terminal outcome is assessed
    Then the assessment is "evidence-backed"

  Scenario: No recorded orchestration evidence keeps the evidence-free assessment
    Given a terminal checkpoint with failed-only own tool results and no recorded orchestration evidence
    When the terminal outcome is assessed
    Then the assessment is "evidence-free"

  Scenario: Counting and assessing never mutate the caller's objects
    Given sub-results and a checkpoint
    When their orchestration evidence is counted and assessed
    Then neither object is mutated
