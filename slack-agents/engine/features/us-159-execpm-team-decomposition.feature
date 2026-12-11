Feature: US-159 — Exec PM decomposes a multi-step task and executes the delegation before replying
  Persona campaign R-CEO-2 (Gate 3) failed re-run 3 on the team-work
  shape: the execution stack completed, but Exec PM decomposed
  nothing, delegated nothing, narrated future intentions, and
  claimed a channel post no receipt backs.

  Scenario: The R-CEO-2 prompt decomposes to the specialist roles
    Given the task "Take the launch one-pager from idea to reviewed draft by Friday."
    When the task decomposition runs
    Then the plan assigns steps to cro, cmo, and cco, with coordination kept by execPM

  Scenario: Another multi-step create shape decomposes the same way
    Given a task asking to gather facts, shape a message, and draft a post
    When the task decomposition runs
    Then the gathering step is assigned to cro, the messaging step to cmo, and the drafting step to cco

  Scenario: Non-create and single-step tasks are not decomposed
    Given a locate task or a single-step create task
    When the task decomposition runs
    Then no plan is returned and no delegation is invented

  Scenario: Delegation messages parse for their own target only
    Given a decomposition plan
    When the team delegation messages are built
    Then each message parses for its own target agent and for no other agent

  Scenario: The re-run 3 reply shape is flagged on both defects
    Given a reply whose substance is planned-action narration and which claims a channel post with no slackPost receipt and no completed sub-results
    When the team-work reply check runs
    Then a planned_action_narration violation and an unbacked_action_claim violation are returned

  Scenario: A receipt-backed action claim passes
    Given a reply claiming a post that an ok slackPost receipt backs
    When the team-work reply check runs
    Then no unbacked_action_claim violation is returned

  Scenario: A delegation report backed by a completed sub-result passes
    Given a reply reporting delegation to a named agent with a completed sub-result from that agent on record
    When the team-work reply check runs
    Then no violation is returned

  Scenario: An honest reply passes
    Given a reply reporting only completed, receipt-backed work and no future-intent narration
    When the team-work reply check runs
    Then no violations are returned
