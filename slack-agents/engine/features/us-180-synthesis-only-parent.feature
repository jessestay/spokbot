Feature: US-180 — Synthesis-only parent generation when sub-work is banked
  As a Spokbot user waiting on a coordinated multi-agent job
  I want a parent with banked sub-work to generate with no tools
  So that delegated steps run exactly once, by the specialist asked,
  and the parent's evidence basis is the sub-work itself

  Scenario: A synthesis-only generation executes no tools
    Given a generateWithTools call with synthesisOnly true
    When the model attempts a fileWrite tool call
    Then no tool is executed and no file is written
    And the generation completes on its text

  Scenario: Synthesis-only completion is judged as orchestration work
    Given a synthesis-only generation with a positive orchestration evidence count
    When the generation finishes text-only
    Then the quality gate allows it as orchestration_work and logs that basis

  Scenario: A parent with banked sub-work asks for synthesis-only generation
    Given execPM whose counted pre-generation sub-work is positive
    When it calls its generation
    Then it passes synthesisOnly true with the positive count

  Scenario: Ordinary runs are unchanged
    Given a parent with no banked sub-work, or a generation without synthesisOnly
    When the model attempts a tool call
    Then tools execute exactly as before
