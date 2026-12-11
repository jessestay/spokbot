Feature: US-161 — Sub-results return in-thread and assemble into the final team package
  Persona campaign R-CEO-2 re-run 5 (Gate 3) scored FAILS on the
  plan §2 team-work shape: the decomposition delegated to cro,
  cmo, and cco, but the CMO leg timed out with no result and no
  gap was reported, the CRO and CCO replies landed as top-level
  channel messages instead of in the prompt's thread, CCO's reply
  was schema narration rather than a draft, no milestones appeared
  in-thread, and the final reply was only the one-line grounding
  fallback. CRO's top-level reply was then claimed as a new
  directive, a self-trigger loop.

  Scenario: A specialist milestone posts in the originating thread
    Given a completed specialist sub-result and the originating directive's channel and ts
    When the sub-result post is built
    Then the post is addressed to that channel with the directive's ts as its thread, never top-level

  Scenario: Narration is not a usable sub-result
    Given sub-results that are empty, planned-action narration, or schema narration
    When sub-result usability is judged
    Then each is unusable, while a completed sub-result with substantive work text is usable

  Scenario: A complete package names who did what, with receipts
    Given usable completed sub-results from every expected specialist and ok receipts backing them
    When the final team package is assembled
    Then the package includes a section per specialist naming the agent, a receipts line naming the backing tools, and is marked complete with no gaps

  Scenario: A failed specialist leg is an explicit gap
    Given an expected specialist leg that failed or is missing
    When the final team package is assembled
    Then that leg appears as an explicit gap naming the agent and the package is not complete

  Scenario: An unusable specialist leg is a gap, not content
    Given an expected specialist leg whose only sub-result is schema narration
    When the final team package is assembled
    Then that leg is counted as a gap, its narration does not appear as package content, and the package is not complete

  Scenario: A crew sub-result reply is never claimed as a new directive
    Given a crew-authored sub-result message that landed top-level
    When the intake claim decision runs
    Then the message is not claimed as a directive, while a human-authored message is claimed
