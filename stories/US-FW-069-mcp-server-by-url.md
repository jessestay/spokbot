# US-FW-069 — A custom MCP server can be added by URL as well as by command

**Story:** As a Spokbot operator, I want to register a custom MCP server by its URL in the same grants configuration that already accepts command servers, so that remote and hosted MCP tools are available to the crew without wrapping them in a local command shim.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-149-mcp-server-by-url.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-069.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-069.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/mcp-server-by-url.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/mcpServerConfig.js`
lands. The contract the tests pin:

- `classifyServerConfig(config)` returns `'stdio'` for a
  config carrying only a non-empty `command`, `'http'` for a
  config carrying only a non-empty `url`, and `'invalid'`
  for anything else — neither field, or both fields at once
  (an ambiguous config is never silently resolved to one
  transport).
- `validateServerConfig(name, config)` returns
  `{ ok: true, transport }` for a usable config and
  `{ ok: false, transport: null, errors }` otherwise: a
  config with neither command nor url, a config with both,
  a url that is not http(s), and a url with credentials
  embedded in it are all refused, and no error message ever
  contains a credential value from the config.
- `buildTransportSpec(config, env)` returns the transport
  spec the MCP client will connect with — for stdio,
  `{ type: 'stdio', command, args }` preserving the command
  and its arguments; for http,
  `{ type: 'streamable-http', url, headers }` with header
  values expanded from `${VAR}` placeholders against the
  supplied environment. A missing environment variable for
  a header placeholder makes the spec invalid instead of
  inventing a value, and an invalid config builds no spec
  at all (null) — the client fails closed and never falls
  back to a local command for a URL server.
- `validateServerConfigs(servers)` validates a whole
  grants-shaped server map and returns one result per
  server name: one invalid entry never poisons the valid
  command servers beside it.

**Background:** Persona campaign row #33 (custom MCP
servers by URL or command), scored
WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-11-29.
Command servers work — the grants configuration defines
25+ command-based servers with per-role grants and the MCP
suites pass — but `engine/mcpClient.js` connects only via
`StdioClientTransport` and throws "has no command
configured" for any server without a `command`, so a
URL-only MCP server cannot be registered at all (code read
verified again 2026-11-30). This story is only the
configuration contract layer: classifying, validating, and
building the transport spec for a server definition, for
both transports, fail-closed. Wiring the HTTP transport
into `engine/mcpClient.js` against this contract and the
live connect exercise follow in the same fix loop. Adding
a server by chat ask is NOT part of this story — the
grants configuration remains the operator's surface, the
same surface command servers already use.

**Acceptance criteria:**

1. Given a server config carrying only a non-empty command, When the config is classified and validated, Then it is a valid stdio server and its transport spec preserves the command and its arguments.
2. Given a server config carrying only an https url, When the config is classified and validated, Then it is a valid http server and its transport spec carries that url.
3. Given a server config carrying neither a command nor a url, When the config is validated, Then it is refused as invalid and no transport spec is built for it.
4. Given a server config carrying both a command and a url, When the config is validated, Then it is refused as ambiguous instead of silently choosing one transport.
5. Given a server config whose url is not http or https, When the config is validated, Then it is refused as invalid.
6. Given a server config whose url embeds credentials, When the config is validated, Then it is refused, and the refusal does not contain the credential value.
7. Given an http server config whose headers use environment placeholders, When its transport spec is built with those variables present, Then the header values are the expanded values from the environment.
8. Given an http server config whose header placeholder names a missing environment variable, When its transport spec is built, Then no spec is built and no header value is invented.
9. Given a grants-shaped server map mixing valid command servers, a valid URL server, and one invalid entry, When the map is validated, Then each server gets its own result and the valid servers still validate.

## Tracking

- GitHub: `stories/US-FW-069-mcp-server-by-url.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
