Feature: US-160 — A generation step compacts its payload to budget and fails fast on an empty streak
  Persona campaign R-CEO-2 re-run 4 (Gate 3) dead-lettered final
  after 6 attempts: the decomposition multiplied large-payload
  model calls across four sub-runs, empty local-model responses
  were answered only by rotating sessions and resending the same
  oversized payload, and no step ever failed fast enough for
  the parent run to answer honestly.

  Scenario: An over-budget payload is compacted, current instruction preserved
    Given a step payload estimating over the step budget with non-core tool schemas and older history messages
    When step payload compaction runs
    Then the returned payload estimates at or under the budget, non-core tool schemas were reduced first, and the current instruction is still present

  Scenario: A within-budget payload is untouched
    Given a step payload estimating at or under the step budget
    When step payload compaction runs
    Then the payload is returned unchanged and marked not compacted

  Scenario: Empties below the streak cap rotate
    Given a step with consecutive empty responses below the exported streak cap
    When the empty-streak decision runs
    Then the decision is "rotate"

  Scenario: Empties at the streak cap fail the step, not the directive
    Given a step with consecutive empty responses at the exported streak cap
    When the empty-streak decision runs
    Then the decision is "fail_step" and the built step failure is structured, names the empty-response-streak reason, and is not retryable

  Scenario: A non-empty response resets the streak
    Given a step whose latest response was non-empty after earlier empties
    When the empty-streak decision runs with the reset count
    Then the decision is "rotate" and no step failure is built from the stale empties
