Feature: Any CEO harness is a thin client of the Bridge API (US-125)
  As the owner of a Spokbot install, I want the Bridge's
  /api/sync/* API to be the one integration surface for whatever
  CEO harness I run, so that swapping the harness never requires
  changing, migrating, or rebuilding the Bridge.
  (Acceptance suite: engine/tests/bridge-client.test.js)

  Scenario: A new harness connects with two config values only
    Given a CEO harness that has only the Bridge API base URL
      and the sync token
    When it connects
    Then it can read the decision queue, record and add
      decisions, append Ship's Log entries, and read and append
      metrics history — with zero changes to the hosted Bridge

  Scenario: Two harnesses share one board state
    Given two different harnesses connected to the same Bridge
    When one of them approves a decision
    Then the other reads the approval on its next queue read,
      from the same single state

  Scenario: A client speaks only the public sync surface
    Given a Bridge client implementation
    When its requests are inspected
    Then every request goes to /api/sync/* with the
      x-bridge-token header, and two clients built for
      different harnesses produce identical requests for the
      same operation

  Scenario: Swapping the harness migrates nothing
    Given the operator swaps the CEO harness
    When the swap completes
    Then no Bridge data was migrated, exported, or re-entered —
      the new harness picks up the same board, queue, and
      history as they stand
