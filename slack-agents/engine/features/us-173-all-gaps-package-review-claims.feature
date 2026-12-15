Feature: US-173 — An all-gaps team package still posts as the package, and a review claim needs a review on record
  US-FW-093 (Gate 3, R-CEO-2 re-run 16): every specialist leg failed
  or was unusable, finalize's package guard discarded the assembled
  all-gaps package and posted the coordinator's own prose claiming
  the draft was written and ready for review; the one artifact any
  leg produced was a single framing sentence claiming the draft
  "has been reviewed", which no grounding rule checked.

  Scenario: The all-gaps package is the final reply
    Given a completed run carrying specialist sub-results where no leg is usable
    When the final reply is chosen
    Then the assembled team package is the final reply, with one explicit gap per expected leg
    And the coordinator's own prose is not posted in its place

  Scenario: A partial package is the final reply, as before
    Given a completed run carrying specialist sub-results where some legs are usable and some are gaps
    When the final reply is chosen
    Then the assembled team package is the final reply

  Scenario: No sub-results means the reply posts unchanged
    Given a completed run carrying no specialist sub-results
    When the final reply is chosen
    Then the reply text is posted unchanged

  Scenario: An unbacked review claim is a grounding violation
    Given a reply claiming work "has been reviewed"
    And no completed sub-delegation is on record for the run
    When the reply is grounding-checked
    Then it carries a 'review' violation

  Scenario: A named review claim needs that agent's completed delegation
    Given a reply claiming work was "reviewed by the Researcher"
    When the reply is grounding-checked
    Then only a completed sub-delegation from the Researcher backs it — a different agent's completed delegation, or the Researcher's failed one, does not

  Scenario: A completed delegation backs an unnamed review claim
    Given a reply claiming work "has been reviewed" with a completed sub-delegation on record and no reviewer named
    When the reply is grounding-checked
    Then the review family makes no violation

  Scenario: "Ready for review" is not a review claim
    Given a reply that only says work is "ready for review"
    When the reply is grounding-checked
    Then the review family makes no violation

  Scenario: An unbacked review claim never posts
    Given a final reply whose unbacked review claim the regenerator repeats
    When finalize grounds the reply
    Then the factual fallback line posts instead

  Scenario: Framing-only artifact content is not a deliverable
    Given a completed leg whose judged artifact content is only framing and review-claim sentences
    When the leg is judged with a task text supplied
    Then it is not usable

  Scenario: A genuine artifact with a framing opener stays usable
    Given a completed leg whose judged artifact content opens with a framing sentence but carries substantive on-subject content after it
    When the leg is judged
    Then the framing-only rule makes no judgement against it
