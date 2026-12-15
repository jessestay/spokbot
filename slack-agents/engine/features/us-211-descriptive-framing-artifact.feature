Feature: US-211 — A drafting artifact that only describes what the draft should cover is judged framing-only at leg completion and at assembly
  US-FW-131 (Gate 3, R-CEO-2 re-run 25): US-210's assembly side was
  live-proven — defective research and messaging legs assembled as
  gaps — but the drafting leg was included on a file that only
  describes what the draft should cover ("The one-pager should cover
  all the key points… It should also include any specific
  deadlines… The tone should be professional… The draft should be
  concise…"). That shape is neither framing/review-claim-only under
  US-173, nor narration, nor subject-free (it echoes the request's
  own words), so every current judge passed it and the package
  shipped a description of a draft instead of a draft.

  Scenario: The re-run 25 drafting file is framing-only at leg completion
    Given a completed drafting leg whose judged artifact content is the re-run 25 drafting file verbatim
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_framing_only

  Scenario: A failed descriptive-framing judgement is recorded on the leg
    Given the re-run 25 drafting leg judged not complete at completion
    When the judgement is applied to the leg
    Then the leg carries status failed and its error is artifact_framing_only, with text and receipts preserved

  Scenario: A leg failed for descriptive framing assembles as a failed gap
    Given the re-run 25 drafting leg after its judgement is applied
    When the team package is assembled
    Then the leg is a gap with reason failed, the package is not complete, and the "should cover" text is not package content

  Scenario: The descriptive-framing judgement is wired into usability without a claim
    Given a completed leg with substantive prose, no artifact claim, and the re-run 25 file as its judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: Descriptive framing judges without any task text
    Given a leg with the re-run 25 judged artifact content and no task text at all
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_framing_only

  Scenario: A genuine draft with one descriptive sentence still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, plus one descriptive "should" sentence about the artifact
    When the leg is judged at completion
    Then it is complete with reason null and the leg is usable

  Scenario: Product-claim "should" sentences are not descriptive framing
    Given a completed leg whose judged artifact content is a genuine draft body whose "should" sentences are claims about the product and the reader's data, not about the artifact
    When the leg is judged at completion
    Then it is complete with reason null

  Scenario: No judged artifact content, no judgement from this story
    Given a completed leg with descriptive "should cover" prose but no write-time or read-back artifact content
    When the leg is judged at completion
    Then this story makes no judgement — complete with reason null
