Feature: US-183 — Artifact claims are verified against receipts and disk, and drafting legs are subject-judged on their prose
  US-FW-103 (Gate 3, R-CEO-2 re-run 20): the one leg the package
  included claimed a file at slice2/team/one-pager-drafting.txt
  that does not exist and was never written, and its draft invented
  a different product ("Customer Service AI") with no mention of
  Spokbot. No assembly rule extracted the claimed path, asked for
  its receipt, checked the file, or subject-judged drafting prose
  when the leg recorded no task text of its own.

  Scenario: A claimed written file path is extracted
    Given a leg text claiming a file written to disk at a named path
    When the artifact claims are extracted
    Then that exact path is returned

  Scenario: A claim with no fileWrite receipt is unbacked
    Given a completed drafting leg claiming a written file with no receipts
    When its usability is judged
    Then it is not usable

  Scenario: A failed write, or a write of a different path, backs nothing
    Given a drafting leg whose fileWrite receipts failed or name another path
    When its usability is judged
    Then it is not usable

  Scenario: A successful fileWrite receipt for the exact path backs the claim
    Given a drafting leg with an ok fileWrite receipt naming the claimed path
    When its usability is judged without an existence check
    Then it stays usable

  Scenario: At assembly the claimed file must exist
    Given a drafting leg with an ok fileWrite receipt for the claimed path
    When usability is judged with an existence check reporting the file missing
    Then it is not usable
    And when the check reports the file exists it stays usable

  Scenario: An unbacked-claim leg assembles as a gap
    Given an expected drafting leg with an unbacked artifact claim
    When the team package is assembled
    Then the leg is an explicit gap and its claim text is not package content

  Scenario: Drafting prose about a different product is off-subject
    Given a drafting leg in the live relay shape, with no task text of its own, whose prose invents a different product
    When its usability is judged against the assembly task text
    Then it is not usable

  Scenario: On-subject drafting prose stays usable
    Given a drafting leg whose prose carries the task's subject terms concentrated in one sentence
    When its usability is judged
    Then it stays usable

  Scenario: Legs outside this story's scope are not judged by it
    Given a non-drafting leg with no artifact claim
    When its usability is judged
    Then this story's rules make no judgement
