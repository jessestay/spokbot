Feature: US-209 — Artifact claims in every written-to-file shape are extracted, and a leg included on a claim has its artifact's content judged
  US-FW-129 (Gate 3, R-CEO-2 re-run 23): the package included the
  CMO and CCO legs on the strength of a single file-write claim
  sentence each — "written the one-pager messaging to the file …"
  and "written the draft of the one-pager in the file …" — phrasings
  the US-FW-103 claim patterns do not extract, so no claim rule
  fired. The legs carried no judged artifact content (the finalize
  read-back only fires for string-argsSummary receipts), so every
  content rule made no judgement; and the files themselves, read
  back from disk, are diary-style meta narration about writing,
  not messaging or a draft. No reviewed draft existed anywhere.

  Scenario: The re-run 23 claim phrasings are extracted
    Given leg texts claiming a written file in the "written the work to the file" and "written the work in the file" phrasings
    When the artifact claims are extracted
    Then both exact paths are returned as artifact claims

  Scenario: A claim-only leg with no judged artifact content is not usable
    Given a completed leg whose entire substantive text is a backed artifact claim and which carries no write-time or read-back artifact content
    When its usability is judged against the original request
    Then it is not usable

  Scenario: A claim-only leg assembles as a gap
    Given such a claim-only leg among the expected steps
    When the team package is assembled
    Then the leg is an explicit gap and its claim sentence is not package content

  Scenario: A claim-only leg with genuine judged content stays usable
    Given a claim-only leg whose judged artifact content is a genuine on-subject deliverable
    When its usability is judged
    Then it stays usable

  Scenario: Meta-narration artifact content is not a deliverable
    Given a claim-backed leg whose judged artifact content is diary-style first-person narration about the act of writing
    When its usability is judged
    Then it is not usable

  Scenario: Planned-action artifact content is not a deliverable
    Given a claim-backed leg whose write-time content opens and closes on what the writer plans to do
    When its usability is judged
    Then it is not usable

  Scenario: Substantive prose beyond the claim is not judged by this rule
    Given a leg with substantive on-subject prose beyond its backed artifact claim and no judged artifact content
    When its usability is judged
    Then this story's claim-only rule makes no judgement

  Scenario: No artifact claim, no judgement from this rule
    Given a leg with substantive prose and no artifact claim at all
    When its usability is judged
    Then this story's rules make no judgement

  Scenario: The claim-only half judges without any task text
    Given a claim-only leg with no judged artifact content and no task text supplied at all
    When its usability is judged
    Then it is not usable
