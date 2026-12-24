# US-FW-204 (BDD) — Crew Postiz tool talks directly to the self-hosted instance
# with a locally-issued token.
#
# Written tests-first from the acceptance criteria in
# stories/US-FW-204-postiz-local-crew-tool.md (Nov 20 BDD/TDD rule).
# The executable contract lives in ../tests/ (node:test):
#   postizClient.test.js — the criteria below, against a mocked instance
#   postizServer.test.js — the MCP server shape and role gate, over stdio
#   postizLive.test.js   — criterion 13, opt-in, skipped without the token

Feature: Spokbot crew Postiz tool (postiz-local)
  As a Spokbot crew agent (the Social Media Agent first)
  I want a Postiz tool that talks directly to our self-hosted instance
  So that the crew can run social posting with no Postiz cloud relay
  and no Postiz Public API in the path

  Scenario: Token comes from the secret store and rides the auth header (AC1)
    Given the environment carries POSTIZ_LOCAL_TOKEN
    When any Postiz operation runs
    Then the request carries the token in the "auth" header
    And the token value appears in no output, audit entry, or error

  Scenario: Missing token fails closed before any network call (AC2)
    Given POSTIZ_LOCAL_TOKEN is unset or empty
    When any Postiz operation runs
    Then the operation fails naming the missing token
    And no network request is made

  Scenario: A rejected token fails closed with no fallback (AC3)
    Given the instance answers 401 for a request
    When an operation runs
    Then the operation fails naming the token as missing, expired, or revoked
    And the request was attempted exactly once
    And no login or other authentication fallback was attempted

  Scenario: List channels (AC4)
    Given a valid token
    When the list-channels operation runs
    Then the tool issues GET /integrations/list
    And returns the instance's channel list

  Scenario: List groups (AC5)
    Given a valid token
    When the list-groups operation runs
    Then the tool issues GET /integrations/customers
    And returns the instance's group list

  Scenario: List posts with parameters (AC6)
    Given a valid token and list parameters
    When the list-posts operation runs
    Then the tool issues GET /posts/list with those parameters
    And returns the instance's posts page

  Scenario: Create a draft (AC7)
    Given a valid token, an integration id, content, and a date
    When the create-draft operation runs
    Then the tool issues POST /posts/ with type "draft"
    And the posts array carries the integration, the content, and the date

  Scenario: Schedule and publish-now (AC8)
    Given a valid token, an integration id, content, and a date
    When the create-post operation runs with type "schedule"
    Then the tool issues POST /posts/ with type "schedule" and that date
    When the create-post operation runs with type "now"
    Then the tool issues POST /posts/ with type "now"

  Scenario: Upload media (AC9)
    Given a valid token and a media file
    When the upload-media operation runs
    Then the tool issues POST /media/upload-server as multipart form data
    And the file travels in the "file" field
    And the tool returns the instance's media record

  Scenario: Delete a post (AC10)
    Given a valid token and a post group id
    When the delete-post operation runs
    Then the tool issues DELETE /posts/<group> with the group id URL-escaped

  Scenario: Role gate refuses an unpermitted role (AC11)
    Given the MCP server is spawned without a permitted MACF_ROLE and role token
    When it starts
    Then it refuses to start, fail closed

  Scenario: Grants wire the tool to the Social Media Agent first (AC12)
    Given the framework grants example
    Then the postiz-local server is registered
    And the CMO role holds the grant
    And any other crew role gains the tool by the same grants edit

  Scenario: Live standing proof on the real instance (AC13)
    Given the locally-issued token is present as POSTIZ_LOCAL_TOKEN
    When the opt-in live suite runs
    Then the channel list reads through the tool
    And a non-public Bluesky draft is created, read back, deleted, and confirmed gone
