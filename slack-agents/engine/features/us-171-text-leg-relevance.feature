Feature: US-171 — A text-only leg is relevance-judged on its prose, framing claims set aside
  US-FW-091 (Gate 3, R-CEO-2 re-run 15): no leg wrote an artifact,
  so US-170's artifact-scoped relevance rule made no judgement, and
  the package shipped an off-subject diary fragment framed as the
  draft, a generic invented research leg, and an empty "has been
  provided" note as full included legs, gaps: none.

  Scenario: An off-subject text leg is not usable
    Given a completed leg with no artifact content and its own task text present
    And its prose shares fewer than two subject terms with its own task text
    When the leg is judged with the package task text supplied
    Then it is not usable

  Scenario: The off-subject text leg assembles as an explicit gap
    Given the same leg assembled into a package with on-subject legs
    When the team package is assembled
    Then the leg is an explicit gap, its prose is not package content, and the package is not complete

  Scenario: A framing sentence does not lend its subject words to the prose
    Given a text-only leg whose prose is a diary fragment off the subject of its task
    And a framing sentence presents that fragment as the initial draft of the deliverable
    When the leg is judged
    Then it is not usable

  Scenario: A framing-only leg is not usable
    Given a text-only leg whose prose is only a claim that the deliverable has been provided, plus a process note about a next review step
    When the leg is judged
    Then it is not usable

  Scenario: An invented generic research leg is not usable
    Given a text-only research leg that reports a failed fetch and invents generic content sharing fewer than two subject terms with its own task text
    When the leg is judged
    Then it is not usable

  Scenario: An on-subject text leg stays usable
    Given a text-only leg whose prose shares at least two subject terms with its own task text
    When the leg is judged
    Then the text-leg relevance rule does not reject it

  Scenario: An artifact leg is judged by the artifact rules only
    Given a leg carrying a genuine on-subject artifact and only a short framing prose line
    When the leg is judged
    Then the text-leg relevance rule makes no judgement and the leg stays usable

  Scenario: A text leg with no task text of its own is not text-judged
    Given a completed text-only leg carrying no task text of its own
    When the leg is judged with only the package task text supplied
    Then the text-leg relevance rule makes no judgement

  Scenario: Without any task text the rule makes no judgement
    Given a completed text-only leg judged with no task text supplied at all
    When the text-leg relevance rule is evaluated
    Then the pre-existing usability rules apply exactly as before
