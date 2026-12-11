Feature: US-166 — Package content narration v2 (US-FW-086)
  Tool-search narration and plan-bookended legs assemble as explicit
  gaps, never as package content.

  Scenario: Tool-search narration is not usable
    Given a completed sub-result whose text is the re-run 10 CCO tool-search narration about the search term "slack_post" and calling loadToolSchema
    When isUsableSubResult runs
    Then it returns false, in both the story shape and the live relay shape

  Scenario: A tool-search narration leg assembles as an explicit gap
    Given an assembled package whose expected CCO leg produced only tool-search narration
    When assembleTeamPackage runs
    Then the CCO leg is an explicit gap, complete is false, and no narration text including "loadToolSchema" appears as package content

  Scenario: A plan-bookended leg is not usable
    Given a completed sub-result that opens with "I will draft" and closes with "I'll draft and post this message as the one-pager" with the deliverable framed as future work throughout
    When isUsableSubResult runs
    Then it returns false

  Scenario: A plan-bookended leg assembles as an explicit gap
    Given an assembled package whose expected CMO leg produced only the plan-bookended text
    When assembleTeamPackage runs
    Then the CMO leg is an explicit gap and complete is false

  Scenario: A substantive leg with a minor narration sentence stays usable
    Given a completed sub-result that opens and closes with delivered content and contains one narration sentence in between
    When isUsableSubResult runs
    Then it returns true

  Scenario: Narration never posts as a milestone
    Given the re-run 10 CCO narration as a sub-result
    When buildSubResultPost runs
    Then it returns null
