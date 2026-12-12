Feature: Official-portal relay — read the contents, relay the need (US-208)
  As a Spokbot owner, I want official-portal items opened
  and read, with their actual contents relayed to me, so
  that I never get a notice reported as if it were the
  document, an invented deadline, or an unverified assertion
  in my name.
  (Acceptance suite: engine/tests/portal-relay.test.js)

  Scenario: An unread item is never relayed as its contents
    Given a portal notice whose contents were not read
    When the relay is attempted
    Then nothing is relayed and the reason is
      contents_unread

  Scenario: Read contents are relayed with what the owner needs
    Given portal contents that were read
    When the relay is attempted
    Then the contents are relayed with a summary naming the
      item and what the owner needs to see

  Scenario: A stated date is carried exactly
    Given read contents that state a date or deadline
    When the relay is attempted
    Then the summary carries exactly that date

  Scenario: No stated date means no invented deadline
    Given read contents that state no date
    When the relay is attempted
    Then the summary carries dueDate null

  Scenario: An assertion with no evidence is blocked
    Given an assertion about a third party with no evidence
      behind it
    When the assertion is checked
    Then it is blocked with the reason unverified_fact

  Scenario: Evidence that does not establish the fact blocks the assertion
    Given an assertion whose evidence does not establish the
      fact, or contradicts the claim
    When the assertion is checked
    Then it is blocked with the reason unverified_fact

  Scenario: Verified supporting evidence allows the assertion
    Given an assertion backed by verified evidence that
      supports the claim
    When the assertion is checked
    Then it is allowed
