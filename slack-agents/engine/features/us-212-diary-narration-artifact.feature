Feature: US-212 — A drafting artifact written as first-person diary narration is judged diary narration at leg completion and at assembly
  US-FW-132 (Gate 3, R-CEO-2 re-run 26): the included drafting leg's
  file is a diary entry — "✅ Awaiting Jesse's approval", writing
  from a desk, remembering March, abstract descriptions of the
  draft's tone and notes, and a closing claim that the draft is
  "attached as one-pager-drafting.txt" (the file claims to attach
  itself). No draft body, none of the task's pain points. The
  existing narration proportion barely touches its sentences, and
  the framing / descriptive-framing / subject judges all pass it,
  so the package shipped a diary entry instead of a draft.

  Scenario: The re-run 26 drafting file is diary narration at leg completion
    Given a completed drafting leg whose judged artifact content is the re-run 26 drafting file verbatim
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_narration_diary

  Scenario: A failed diary-narration judgement is recorded on the leg
    Given the re-run 26 drafting leg judged not complete at completion
    When the judgement is applied to the leg
    Then the leg carries status failed and its error is artifact_narration_diary, with text and receipts preserved

  Scenario: A leg failed for diary narration assembles as a failed gap
    Given the re-run 26 drafting leg after its judgement is applied
    When the team package is assembled
    Then the leg is a gap with reason failed, the package is not complete, and the "Awaiting Jesse's approval" text is not package content

  Scenario: The diary-narration judgement is wired into usability without a claim
    Given a completed leg with substantive prose, no artifact claim, and the re-run 26 file as its judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: Diary narration judges without any task text
    Given a leg with the re-run 26 judged artifact content and no task text at all
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_narration_diary

  Scenario: A genuine draft with one diary sentence still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, plus one diary sentence ("I'm writing this from my desk.")
    When the leg is judged at completion
    Then it is complete with reason null and the leg is usable

  Scenario: An approval status line over a genuine draft still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, headed by a review/approval status line
    When the leg is judged at completion
    Then it is complete with reason null

  Scenario: One abstract-description sentence in a genuine draft still completes
    Given a completed leg whose judged artifact content is a genuine draft body that also contains one abstract-description sentence about the draft ("The tone is professional and to-the-point.")
    When the leg is judged at completion
    Then it is complete with reason null

  Scenario: No judged artifact content, no judgement from this story
    Given a completed leg with diary-style prose but no write-time or read-back artifact content
    When the leg is judged at completion
    Then this story makes no judgement — complete with reason null
