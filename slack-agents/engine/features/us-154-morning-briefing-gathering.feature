Feature: A morning-briefing ask gets a gathered briefing (US-154)
  As a person working with the Spokbot crew in Slack, I want
  asking "What's the state of everything this morning?" to
  produce one prioritized briefing gathered from the crew's
  known status sources, so that I start my morning informed
  instead of being told the crew cannot check anything.
  (Acceptance suite: engine/tests/morning-briefing.test.js)

  Scenario: The R-CEO-1 prompt is a briefing ask
    Given the message "What's the state of everything this morning?"
    When it is classified
    Then it is recognised as a morning-briefing request

  Scenario: Ordinary messages are not briefing asks
    Given a file-write task, a specific factual question, and a greeting
    When each is classified
    Then none is recognised as a morning-briefing request

  Scenario: The briefing has defined sources
    Given the crew's known status sources
    When they are enumerated
    Then they include the standup state, the Vikunja board, and
      the open decisions awaiting the user

  Scenario: A briefing is prioritized and decision-aware
    Given source data with a blocker, a user-owned decision, and routine work
    When the briefing is built
    Then the blocker and the decision come before the routine work,
      the decision is surfaced as the user's to make, and no raw
      scorecard metrics appear

  Scenario: One unavailable source does not sink the briefing
    Given one source unavailable and the others present
    When the briefing is built
    Then the unavailable source is named for that source only, the
      rest is delivered, and there is no general no-access claim

  Scenario: An empty morning is reported honestly
    Given every source empty
    When the briefing is built
    Then it says nothing pressing was found, names the sources
      checked, and does not ask the user to clarify

  Scenario: The re-run 2 failure shapes are flagged
    Given a candidate reply claiming no access to real-time data
      or external systems, or asking the user to specify files,
      URLs, or tools
    When the briefing quality check runs
    Then capability_disclaimer and clarification_only violations
      are flagged respectively

  Scenario: The deterministic briefing passes its own check
    Given the briefing built from source data
    When the briefing quality check runs on it
    Then it reports no violations

  Scenario: Noisy standup blockers are sanitized to plain language
    Given standup blockers with per-agent failure counts and a raw engine-gap line
    When the briefing is built
    Then blockers name the affected Bots in plain language with no counts,
      no engine tag, no gap code, and no file path

  Scenario: No waiting decisions are stated explicitly
    Given a briefing with content but no user-owned decisions waiting
    When the briefing is built
    Then it states that no decisions are waiting for the user

  Scenario: Raw metrics in a candidate reply are flagged
    Given a candidate reply containing raw failure counts or an engine line
    When the briefing quality check runs
    Then a raw_metrics violation is flagged, and the sanitized
      deterministic briefing passes its own check
