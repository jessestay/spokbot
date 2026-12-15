Feature: US-182 — Decomposition legs carry tool-backed steps, are evidence-classified on their own text, and never resume a gate-rejected checkpoint
  US-FW-102 (Gate 3, R-CEO-2 re-run 19): the package posted with
  all three specialist legs as gaps — every leg answered exactly
  the prose task it was given and the quality gate rejected each
  text-only answer as no_result. The leg tasks named no tool step,
  the evidence classification was inherited from the parent's
  wording, and the cmo/cco legs resumed the checkpoint that held
  their already-rejected conversation on every retry.

  Scenario: A built leg task names a tool-backed artifact step
    Given a decomposition plan step for the research role
    When the leg task text is built for the one-pager deliverable
    Then the text names the leg's deterministic artifact file
    And the text instructs writing the leg's output to that file

  Scenario: A legacy prose-only leg task is detected
    Given a leg task text that asks only for a prose report
    When the text is checked for a tool-backed step
    Then it is reported as carrying no tool-backed step
    And a built leg text is reported as carrying one

  Scenario: The parent's quoted wording does not classify the leg
    Given a leg task text whose only action word appears inside the quoted original request
    When the leg's evidence classification is computed
    Then the leg is not classified evidence-required

  Scenario: The leg's own action wording classifies the leg
    Given a leg task text whose own imperative wording directs posting the result
    When the leg's evidence classification is computed
    Then the leg is classified evidence-required

  Scenario: A gate-rejected leg checkpoint is not resumed
    Given a leg checkpoint whose history ends with an assistant text turn and no successful tool result
    When a retry assesses whether to resume it
    Then the assessment is restart-fresh

  Scenario: A leg checkpoint with banked tool work resumes
    Given a leg checkpoint carrying at least one successful tool result
    When a retry assesses it
    Then the assessment is resume

  Scenario: A terminal leg checkpoint is never re-driven
    Given a leg checkpoint with a terminal status
    When a retry assesses it
    Then the assessment is complete

  Scenario: Artifact paths are deterministic and per-role
    Given the artifact path builder
    When it is called twice for the same role and deliverable, and once for another role
    Then the same-role calls return the same path and the other role's path differs
