Feature: Reporting integrity: counts with composition, claims labeled (US-201)
  As the owner reading the Spokbot crew's reports, I want
  every count to carry its composition and every load-bearing
  claim to carry a verified or unverified label earned in the
  current run, so that I never act on a bare total or on a
  claim nobody actually checked this time.
  (Acceptance suite: engine/tests/reporting-integrity.test.js)

  Scenario: A count always carries its composition
    Given a set of rows, some of them test or internal rows
    When the rows are counted
    Then the result is an object carrying the counted rows,
      the excluded rows, and the total rows that existed —
      never a bare number

  Scenario: A count with nothing to exclude counts everything
    Given a set of rows with no test or internal rows
    When the rows are counted
    Then the excluded count is zero and the counted count
      equals the total

  Scenario: A claim checked against a live source read this run is verified
    Given a claim whose named live source was actually read
      in this run
    When claims are verified
    Then the claim is labeled verified

  Scenario: A claim whose source was not read this run is labeled unverified
    Given a claim whose named live source was not read in
      this run
    When claims are verified
    Then the claim is labeled unverified, and the label
      travels with the claim in the output

  Scenario: A built report carries composition and labels throughout
    Given counts and claims
    When a report is built
    Then the report's counts carry their full composition
      and every claim carries its verified or unverified
      label

  Scenario: A prior report is never a live source
    Given a claim sourced from a previous report that
      arrives labeled verified
    When a report is built
    Then the built report labels that claim unverified
