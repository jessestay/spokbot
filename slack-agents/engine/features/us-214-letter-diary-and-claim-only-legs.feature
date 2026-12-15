Feature: US-214 — A letter-form diary artifact, and a claim-only leg text, are judged as gaps
  US-FW-134 (Gate 3, R-CEO-2 re-run 28): the included drafting leg's
  file is first-person diary narration in letter form ("Dear
  execPM, I'm writing this from my couch… Last Tuesday, I was tasked
  with taking the launch one-pager from idea to reviewed draft by
  Friday… Looking forward to your feedback, [Your Name]") — US-212's
  diary rule requires an approval or self-attachment bookend and
  its patterns barely touch past-tense recount, so it passed. And
  both included legs' package texts were claim-only sentences
  ("has been drafted and saved… Please review and provide any
  feedback by Friday") — assembly included them on the strength of
  the claims while the judged content behind them was a diary
  letter and generic subject-free timeline prose.

  Scenario: The re-run 28 letter-form drafting file is diary narration at leg completion
    Given a completed drafting leg whose judged artifact content is the re-run 28 drafting file verbatim, with no approval claim and no self-referential attachment claim
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_narration_diary

  Scenario: A failed letter-diary judgement is recorded on the leg
    Given the re-run 28 drafting leg judged not complete at completion
    When the judgement is applied to the leg
    Then the leg carries status failed and its error is artifact_narration_diary, with text and receipts preserved

  Scenario: A leg failed for letter-diary narration assembles as a failed gap
    Given the re-run 28 drafting leg after its judgement is applied
    When the team package is assembled
    Then the leg is a gap with reason failed, the package is not complete, and the "from my couch" text is not package content

  Scenario: The letter-diary judgement is wired into usability without a claim
    Given a completed leg with substantive prose, no artifact claim, and the re-run 28 letter file as its judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: Letter-diary narration judges without any task text
    Given a leg with the re-run 28 judged artifact content and no task text at all
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_narration_diary

  Scenario: A genuine draft with one diary sentence still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, plus one diary sentence ("I'm writing this from my couch.")
    When the leg is judged at completion
    Then it is complete with reason null and the leg is usable

  Scenario: A genuine draft opened by a letter salutation still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, opened by "Dear execPM,"
    When the leg is judged at completion
    Then it is complete with reason null

  Scenario: A claim-only leg text over generic subject-free judged content is not usable
    Given a completed messaging leg whose returned text is the re-run 28 CMO claim text verbatim and whose judged artifact content is the re-run 28 messaging file verbatim (generic timeline prose, no Spokbot content, no pain points)
    When its usability is judged
    Then it is not usable

  Scenario: A claim-only leg assembles as an unusable gap
    Given the re-run 28 CMO leg
    When the team package is assembled
    Then the leg is not included, it is a gap with reason unusable, the package is not complete, and the "has been drafted and saved" text is not package content

  Scenario: A claim-only leg with a receipt but no judged artifact content is not usable
    Given a completed leg whose returned text is the re-run 28 CMO claim text, with a successful fileWrite receipt recording no content
    When its usability is judged
    Then it is not usable

  Scenario: A claim-only leg with no judged content is unusable without any task text
    Given the same claim-only leg with no judged artifact content
    When its usability is judged with no task text supplied
    Then it is not usable

  Scenario: A claim-only leg text over a genuine deliverable stays usable and included
    Given a completed leg whose returned text is the re-run 28 CCO claim text and whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points
    When its usability is judged and the team package is assembled
    Then it is usable and the leg is included
