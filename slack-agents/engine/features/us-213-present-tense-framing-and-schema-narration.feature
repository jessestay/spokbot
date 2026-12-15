Feature: US-213 — A present-tense description of a draft, and tool-schema narration as a leg's text, are judged as gaps
  US-FW-133 (Gate 3, R-CEO-2 re-run 27): the included drafting leg's
  file only describes the draft in the present tense ("It's a
  high-level overview… It includes an executive summary, project
  goals, key features, timelines, and budget breakdown. The draft
  will be reviewed by the team on Friday.") — US-211's
  descriptive-framing rule requires modal "should" phrasing, so the
  same defect in a different tense passed. And the included CMO
  leg's package text is tool-schema narration ("I have attached
  the schema for the fileWrite tool… I will then write the
  fileWrite call directly without additional tool calls or results
  as text") — no current rule judges a leg text that is about the
  tooling instead of the work.

  Scenario: The re-run 27 drafting file is framing-only at leg completion
    Given a completed drafting leg whose judged artifact content is the re-run 27 drafting file verbatim, arriving via a claim-shaped leg text
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_framing_only

  Scenario: A failed present-tense framing judgement is recorded on the leg
    Given the re-run 27 drafting leg judged not complete at completion
    When the judgement is applied to the leg
    Then the leg carries status failed and its error is artifact_framing_only, with text and receipts preserved

  Scenario: A leg failed for present-tense framing assembles as a failed gap
    Given the re-run 27 drafting leg after its judgement is applied
    When the team package is assembled
    Then the leg is a gap with reason failed, the package is not complete, and the "executive summary, project goals" text is not package content

  Scenario: The present-tense framing judgement is wired into usability without a claim
    Given a completed leg with substantive prose, no artifact claim, and the re-run 27 file as its judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: Present-tense framing judges without any task text
    Given a leg with the re-run 27 judged artifact content and no task text at all
    When the leg is judged at completion
    Then it is not complete and the reason is artifact_framing_only

  Scenario: A genuine draft with one present-tense descriptive sentence still completes
    Given a completed leg whose judged artifact content is a genuine draft body carrying the task's subject terms and pain points, plus one present-tense descriptive sentence about the artifact ("It includes a short section on setup costs.")
    When the leg is judged at completion
    Then it is complete with reason null and the leg is usable

  Scenario: Present-tense descriptions of the product in a genuine draft still complete
    Given a completed leg whose judged artifact content is a genuine draft body in which present-tense descriptive sentences describe the product ("Spokbot includes a local-first model router", "It is open source and self-hosted")
    When the leg is judged at completion
    Then it is complete with reason null

  Scenario: No judged artifact content, no artifact judgement from this story
    Given a completed leg with present-tense descriptive prose about a draft but no write-time or read-back artifact content
    When the leg is judged at completion
    Then this story makes no judgement — complete with reason null

  Scenario: Tool-schema narration as a leg's returned text is not usable
    Given a completed messaging leg whose returned text is the re-run 27 CMO leg text verbatim, with no receipts and no judged artifact content
    When its usability is judged
    Then it is not usable

  Scenario: A tool-schema-narration leg assembles as an unusable gap
    Given the re-run 27 CMO leg
    When the team package is assembled
    Then the leg is not included, it is a gap with reason unusable, the package is not complete, and the "attached the schema for the fileWrite tool" text is not package content

  Scenario: Tool-schema narration is unusable without any task text
    Given the re-run 27 CMO leg
    When its usability is judged with no task text supplied
    Then it is not usable

  Scenario: A genuine messaging leg that merely mentions a tool name stays usable
    Given a completed messaging leg whose returned text is genuine substantive messaging work carrying the task's subject terms and pain points, with one sentence mentioning a tool by name inside a substantive claim
    When its usability is judged
    Then it is usable
