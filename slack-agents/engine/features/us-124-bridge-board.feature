Feature: The Bridge board lives in the hosted Bridge app, and clients hold no board state (US-124)
  As a Spokbot operator, I want the Bridge to ship as a component
  of the default install with the hosted Bridge app as the single
  system of record, so that every install gets the same command
  deck and no second board can drift from the first.
  (Acceptance suite: engine/tests/bridge-client.test.js)

  Scenario: A client reads the decision queue from the hosted app
    Given a Bridge client configured with the API base URL and
      the sync token
    When the client reads the decision queue
    Then the request goes to GET /api/sync/decisions with the
      x-bridge-token header, and the queue returned is the
      hosted app's queue

  Scenario: An approval is recorded through the API, never locally
    Given a decision waiting on the hosted board
    When a client approves it
    Then the client posts {slug, status: "approved"} to
      /api/sync/decide, and a second client reading the queue
      afterwards sees the same status

  Scenario: An invalid decision status never reaches the network
    Given a Bridge client
    When decide is called with a status outside
      open|approved|deferred|dismissed
    Then the client rejects it locally and no network call is made

  Scenario: A bad token is rejected and never exposed
    Given a client configured with a wrong sync token
    When it calls the Bridge API
    Then the hosted app rejects the call, and the failure the
      client surfaces does not contain the token value

  Scenario: An unreachable Bridge is a failure, not a fallback
    Given the hosted Bridge app is unreachable
    When a client call is made
    Then the failure is reported as a Bridge failure — the
      client never serves a local copy of the board
