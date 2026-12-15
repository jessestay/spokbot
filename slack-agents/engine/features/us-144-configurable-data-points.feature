Feature: Operators configure the data points the crew tracks (US-144)
  As an operator running a Spokbot crew, I want to define
  new data points for the crew's tracking in configuration —
  each with a name, a source type, a collection route, and
  the series it feeds — so that the crew's reporting can
  grow to cover a new funnel, product, or platform by
  editing configuration alone, and any source that cannot
  be measured shows up as a named gap instead of a silent
  zero.
  (Acceptance suite: engine/tests/configurable-data-points.test.js)

  Scenario: A data point added to configuration is tracked
    Given a valid data point definition added to the
      configuration
    When the next tracking report is built
    Then the new point appears in the report, with no code
      change and no restart

  Scenario: An incomplete definition is rejected by name
    Given a data point definition missing a name, source
      type, collection route, or series
    When the definition is validated
    Then validation fails with an error naming each missing
      or invalid field, and the definition is not tracked

  Scenario: A measured point carries its value and source
    Given a configured data point with a successful reading
    When a tracking report is built
    Then the point appears as a measured entry carrying its
      value, its reading timestamp, its source route, and
      the series it feeds

  Scenario: A true zero is a measured zero
    Given a configured data point whose true reading is
      zero
    When a tracking report is built
    Then the point is reported as a measured zero, not as
      a gap

  Scenario: An unreachable source is a named gap, never a zero
    Given a configured data point whose source is
      unreachable or whose reading is in error
    When a tracking report is built
    Then the point appears as a named gap carrying the
      reason, and no zero is fabricated for it

  Scenario: An uninstrumentable source is a standing gap
    Given a data point defined as not instrumentable, with
      a gap reason recorded in its definition
    When any tracking report is built
    Then the point appears as a standing named gap carrying
      that reason

  Scenario: A lifecycle chain renders in order, gaps named
    Given configured data points for a lifecycle chain
      (attention, signup, email engagement, checkout,
      purchase)
    When a chain view is built for that chain
    Then the stages appear in chain order, each one either
      measured with its value or a named gap

  Scenario: No configuration is a caller error
    Given no configuration at all
    When a tracking report is built
    Then the call fails with a TypeError instead of
      returning a silently empty report
