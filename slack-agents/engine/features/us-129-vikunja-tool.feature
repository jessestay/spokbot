Feature: Vikunja ships as a default bundled tool in the Spokbot install (US-129)
  As a Spokbot operator, I want Vikunja bundled as a default
  tool in the default install, configured per install against
  the Vikunja API, so that every install gets a real work
  queue the crew plans and updates against.
  (Acceptance suite: engine/tests/vikunja-tool.test.js)
  (Live acceptance: the Gate 4 round-trip against a real
  Vikunja instance in the launch driver's TOOL-INTEGRATION
  TEST ROSTER, plus the pre-launch sync gate against Jesse's
  live Vikunja — a mock-only pass does not count)

  Scenario: A task created through the tool is proven by read-back
    Given a real Vikunja instance connected via the tool's
      per-install config
    When the crew creates a task in a project through the tool
    Then a read of the project afterwards contains the task
      with the same title and state

  Scenario: A task update round-trips through the API
    Given an existing task in the connected Vikunja
    When the crew updates the task through the tool
    Then a re-read of the task shows the new state

  Scenario: The tool works on any install from config alone
    Given a fresh Spokbot install
    When the operator sets the Vikunja base URL and API token
      in the tool's config
    Then the tool lists tasks from that install's Vikunja with
      no code change and no other install's values present

  Scenario: A bad token fails closed and is never exposed
    Given a wrong or missing API token
    When a tool call is made
    Then the call fails as a Vikunja failure and the token
      value appears in no error message or log line

  Scenario: An unreachable Vikunja has no local fallback
    Given the configured Vikunja is unreachable
    When a tool call is made
    Then the failure is reported as a Vikunja failure and no
      local copy of the queue is used

  Scenario: The pre-launch sync gate reconciles the live instance
    Given Jesse's current live Vikunja
    When the sync verification runs the shipped tool against it
    Then task counts, states, and ID mapping reconcile between
      the live instance and the tool's model, and any mismatch
      blocks launch until it is resolved
