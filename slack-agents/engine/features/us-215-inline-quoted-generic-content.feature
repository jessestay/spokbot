Feature: US-215 — A leg quoting its artifact content inline is judged on the quoted content
  US-FW-135 (Gate 3, R-CEO-2 re-run 29): the only included leg was
  the CMO leg, whose file is two generic deadline sentences ("The
  launch one-pager should be reviewed by Friday. Timely
  communication and meeting deadlines are crucial for a successful
  launch.") with no Spokbot, no pain points, and no positioning.
  The leg quoted that content inline, so it assembled on the quote —
  US-214's strict distinctive-subject check fires only for
  claim-only texts, and the looser overlap rule counts the generic
  deliverable vocabulary (launch, reviewed, Friday) as on-subject.

  Scenario: A leg quoting generic subject-free content inline is not usable
    Given a completed messaging leg whose returned text quotes its judged artifact content inline, the re-run 29 messaging file verbatim (generic deadline prose, no Spokbot content, no pain points)
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: A leg quoting generic content inline assembles as an unusable gap
    Given the re-run 29 CMO leg quoting its generic content inline
    When the team package is assembled
    Then the leg is not included, it is a gap with reason unusable, the package is not complete, and the "Timely communication and meeting deadlines are crucial" text is not package content

  Scenario: A bare inline quote of generic content is not usable
    Given a completed leg whose returned text is only the inline quote of its generic judged content, with no framing or claim sentence
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: A claim sentence around a generic inline quote does not cure it
    Given a completed leg whose returned text mixes one claim sentence with an inline quote of the same generic judged content
    When its usability is judged with the task text supplied
    Then it is not usable

  Scenario: A leg quoting a genuine deliverable inline stays usable and included
    Given a completed leg whose returned text quotes inline a genuine deliverable body carrying the task's distinctive subject terms and audience pain points
    When its usability is judged and the team package is assembled
    Then it is usable and the leg is included

  Scenario: The inline-quote subject judgement makes no judgement without a task text
    Given a completed leg whose returned text quotes inline the generic re-run 29 content
    When its usability is judged with no task text supplied at all
    Then the leg is judged by the other rules alone (the inline-quote subject judgement does not fire)
