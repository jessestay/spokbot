Feature: US-170 — Echo judged on each leg's own write, and an off-subject draft is a gap
  US-FW-090 (Gate 3, R-CEO-2 re-run 14): two legs wrote the same
  shared path; the assembly-time read-back laundered the first
  leg's echo-write into a pass, and the surviving draft artifact
  was an off-subject narrative no existing rule rejected.

  Scenario: A shared-path overwrite does not launder an echo-write
    Given two legs wrote to the same artifact path
    And the first leg's own last fileWrite content is its task instruction text
    And the assembly-time read-back content is the second leg's genuine text
    When the first leg is judged with its task text supplied
    Then it is not usable

  Scenario: The echo leg is a gap while the genuine writer is included
    Given the same two legs assembled into a package with the task text supplied
    When the team package is assembled
    Then the echo leg is an explicit gap and the genuine leg is included

  Scenario: A leg is judged on its last own write, not a superseded echo
    Given a leg that wrote an echo and then overwrote the path with a genuine draft
    When the leg is judged with its task text supplied
    Then the echo rule does not reject it

  Scenario: Receipts carrying no content fall back to the read-back
    Given a leg whose fileWrite receipts carry no written content
    And a supplied read-back artifact content equal to its task text
    When the leg is judged with its task text supplied
    Then it is not usable, exactly as US-169 specifies

  Scenario: An off-subject draft artifact is a gap
    Given a deliverable leg whose artifact shares fewer than two subject terms with its task
    When the leg is judged with its task text supplied
    Then it is not usable and assembles as an explicit gap

  Scenario: An on-subject draft artifact stays usable
    Given a deliverable leg whose artifact shares at least two subject terms with its task
    When the leg is judged with its task text supplied
    Then the draft-relevance rule does not reject it

  Scenario: A leg with no artifact is not judged for draft relevance
    Given a completed leg carrying no artifact content
    When the leg is judged with its task text supplied
    Then the draft-relevance rule makes no judgement

  Scenario: Without a task text the new rules make no judgement
    Given a completed leg judged with no task text supplied
    When the write-time echo and draft-relevance rules are evaluated
    Then the pre-existing usability rules apply exactly as before
