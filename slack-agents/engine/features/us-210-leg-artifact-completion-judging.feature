Feature: US-210 — A leg's written artifact is judged at leg completion, and a defective artifact returns the leg as failed with the reason recorded
  US-FW-130 (Gate 3, R-CEO-2 re-run 24): US-209 was live-proven —
  assembly now gaps claim-only and narration legs honestly — but the
  legs are still banked as completed when they finish. The CCO
  drafting leg's file is a plan to draft ("I'll be drafting this from
  my couch… here's what I'll be doing: 1. Review… 2. Identify…
  4. Finalize and submit…"), a shape the narration discipline does
  not catch in artifact content; the CRO research leg's file is a
  generic, subject-free brief with an invented teal color scheme and
  no source behind it, and the US-101 source-evidence rule makes no
  judgement when a leg carries judged content. Nothing upstream can
  react to a leg that reported success.

  Scenario: The re-run 24 drafting file is plan narration at leg completion
    Given a completed drafting leg whose judged artifact content is the re-run 24 drafting file verbatim
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_plan_narration

  Scenario: The re-run 24 research file has no source evidence at leg completion
    Given a completed research leg whose judged artifact content is the re-run 24 research file verbatim and which carries no successful source-consulting receipt
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_no_source_evidence

  Scenario: Subject-free artifact content fails at leg completion
    Given a completed leg whose judged artifact content shares fewer than two subject terms with its task
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_subject_free

  Scenario: Framing-only artifact content fails at leg completion
    Given a completed leg whose judged artifact content is only framing and review-claim sentences
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_framing_only

  Scenario: Genuine artifact content completes
    Given a completed leg with genuine on-subject judged artifact content
    When the leg is judged at completion
    Then it is complete and the reason is null

  Scenario: A research leg with a source receipt and genuine content completes
    Given a completed research leg with a successful source-consulting receipt and genuine sourced judged content
    When the leg is judged at completion
    Then it is complete and the reason is null

  Scenario: No judged artifact content, no judgement from this story
    Given a completed leg with no write-time or read-back artifact content
    When the leg is judged at completion
    Then this story makes no judgement — complete with reason null

  Scenario: A failed judgement is recorded on the leg
    Given a leg judged not complete at completion
    When the judgement is applied to the leg
    Then the leg carries status failed and its error is the recorded reason, with text and receipts preserved

  Scenario: The leg-completion judgement is wired into usability without a claim
    Given a completed leg with substantive prose, no artifact claim, and plan-narration judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: A leg failed at completion assembles as a failed gap
    Given the re-run 24 drafting leg after its judgement is applied
    When the team package is assembled
    Then the leg is a gap with reason failed, the package is not complete, and the plan narration is not package content

  Scenario: Narration and framing judge without any task text
    Given a leg with plan-narration judged artifact content and no task text at all
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_plan_narration
