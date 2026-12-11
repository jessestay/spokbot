Feature: A custom MCP server can be added by URL as well as by command (US-149)
  As a Spokbot operator, I want to register a custom MCP
  server by its URL in the same grants configuration that
  already accepts command servers, so that remote and hosted
  MCP tools are available to the crew without a local shim.
  (Acceptance suite: engine/tests/mcp-server-by-url.test.js)

  Scenario: A command-only config is a valid stdio server
    Given a server config carrying only a non-empty command
    When the config is classified and validated
    Then it is a valid stdio server and its transport spec
      preserves the command and its arguments

  Scenario: A URL-only config is a valid http server
    Given a server config carrying only an https url
    When the config is classified and validated
    Then it is a valid http server and its transport spec
      carries that url

  Scenario: A config with neither command nor url is refused
    Given a server config carrying neither a command nor a url
    When the config is validated
    Then it is refused as invalid and no transport spec is
      built for it

  Scenario: A config with both command and url is refused as ambiguous
    Given a server config carrying both a command and a url
    When the config is validated
    Then it is refused as ambiguous instead of silently
      choosing one transport

  Scenario: A non-http(s) url is refused
    Given a server config whose url is not http or https
    When the config is validated
    Then it is refused as invalid

  Scenario: A url with embedded credentials is refused without leaking them
    Given a server config whose url embeds credentials
    When the config is validated
    Then it is refused, and the refusal does not contain the
      credential value

  Scenario: Header placeholders expand from the environment
    Given an http server config whose headers use environment
      placeholders
    When its transport spec is built with those variables
      present
    Then the header values are the expanded values

  Scenario: A missing header environment variable builds no spec
    Given an http server config whose header placeholder names
      a missing environment variable
    When its transport spec is built
    Then no spec is built and no header value is invented

  Scenario: One invalid entry does not poison a grants map
    Given a grants-shaped server map mixing valid command
      servers, a valid URL server, and one invalid entry
    When the map is validated
    Then each server gets its own result and the valid
      servers still validate
