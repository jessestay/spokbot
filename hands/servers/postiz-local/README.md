# postiz-local — the crew's direct Postiz tool (US-FW-204)

An MCP server in the Spokbot Hands layer that talks **directly to Jesse's
self-hosted Postiz instance** at `publisher.staynalive.com`, through the
same backend routes the instance's own web UI calls. **No Postiz cloud
relay, no Postiz Public API in the path.**

Story: `stories/US-FW-204-postiz-local-crew-tool.md`
BDD: `features/us-fw-204-postiz-local-tool.feature`
Instance-side half: the patches this tool depends on (the connector schema-compat shim and the local-auth patch) plus the connector health checks are versioned in-repo at `ops/postiz-instance-patches/` — the canonical source for the instance side of this integration.

## Why this exists

The bundled Postiz connector reaches the instance through Postiz's cloud
MCP relay; when upstream changed its response schema (Dec 23, 2026), the
relay rejected the instance's answers for a day. Jesse directed the fully
local route: the instance is open source and ours, so the crew talks to it
directly. He rejected the Public API key route, approved patching the
instance with our own local auth, and directed the integration to live
here, as a crew tool — the Social Media Agent (CMO) first.

Not to be confused with `slack-agents/utils/postizTool.js` (US-FW-047):
that is an engine utility for deleting a post *on the platform* via the
Postiz Public API. This server is the crew's general Postiz hand —
channels, posts, media — over the instance's local routes.

## Tools

| Tool | Instance route |
|---|---|
| `postiz_list_channels` | `GET /integrations/list` |
| `postiz_list_groups` | `GET /integrations/customers` |
| `postiz_list_posts` | `GET /posts/list` |
| `postiz_get_post` | `GET /posts/:id` |
| `postiz_create_post` | `POST /posts/` — type `draft` \| `schedule` \| `now` |
| `postiz_upload_media` | `POST /media/upload-server` (multipart, field `file`) |
| `postiz_delete_post` | `DELETE /posts/:group` (give it a post id or a group id) |

Instance contract notes (read from the instance's own source, Dec 23,
2026 — the shapes the first live proof got wrong by assuming):

- **Create returns `[{postId, integration}]`** — an array, and no group
  id. Get the group from `postiz_get_post` (its result carries `group`).
- **The list hides past-dated drafts.** `GET /posts/list` only lists
  non-published posts dated now or later, so a draft whose date has
  passed never appears there; read it back by id instead. List responses
  travel with minified keys; the client expands them to full names.
- **Delete answers `{error: true}` (HTTP 200) when a group matches
  nothing.** The client surfaces that as an error — a delete that
  deleted nothing is never reported as success.

## Auth — one seam, fail closed

- The instance's middleware accepts the session as a plain `auth` header.
  This tool sends the **locally-issued bearer token** (from the instance's
  local-auth patch; the hash lives server-side and the token is revocable)
  in that header.
- The token is read from **`POSTIZ_LOCAL_TOKEN`** in the process
  environment — Spokbot's secret store — at request time. It is never
  hardcoded, never written to disk, and never appears in output, audit
  entries, or error messages.
- Missing token → the call fails **before any network request**, naming
  the missing token.
- Instance answers 401/403 → the call fails closed naming the token as
  missing, expired, or revoked, after **exactly one attempt**. There is no
  password login, no session flow, and no fallback anywhere in this server.
- Instance base URL defaults to `https://publisher.staynalive.com/api`;
  override with `POSTIZ_LOCAL_URL` for another install.

## Role gate (server-side, layer 2)

Mirroring `servers/finance`: the server refuses to start unless
`MACF_ROLE` names a role in `POSTIZ_LOCAL_ROLES` (default `CMO`) and
`MACF_ROLE_TOKEN` matches that role's token (env `MACF_<ROLE>_ROLE_TOKEN`
or the hands `.role-tokens` file). Grants are layer 1: `postiz-local` is
registered in `hands/grants.example.json` and granted to the **cmo** role.
**Any other crew agent gets the tool the same way** — add `postiz-local`
to its role list in grants (and to `POSTIZ_LOCAL_ROLES` if it should pass
the server-side gate). No code change.

Every tool call is audit-logged to `hands/logs/postiz-local-audit.log`
(tool, argument keys only, outcome, short summary).

## Worf gate (US-FW-207)

After the role gate passes and before the server serves, startup asks
**Worf's private-data gate** (`hands/servers/worf-gate`) for a
use-credential decision on the `POSTIZ_LOCAL_TOKEN` reference — the
first flow wired through the gate, per Jesse's rule that all private
data in Spokbot goes through Worf first. Only an explicit allow lets
startup continue: a deny, an escalation, or an unreachable gate
refuses the start (exit 2, naming the gate). The gate sees the
reference name only, never the token value, and its audit records the
decision.

## Tests

```
node --test hands/servers/postiz-local/tests/postizClient.test.js   # mocked instance: auth seam + request shapes
node --test hands/servers/postiz-local/tests/postizServer.test.js   # real server over stdio: role gate + tool list
node --test hands/servers/postiz-local/tests/postizGateWiring.test.js  # US-FW-207: gate allow/deny/unreachable at startup
POSTIZ_LOCAL_TOKEN=… node --test hands/servers/postiz-local/tests/postizLive.test.js  # opt-in live proof (skips without the token)
```

The live suite is the standing proof: channel list read, then a
**non-public** Bluesky draft created, read back, deleted, and confirmed
gone. Nothing public is ever posted by the tests.

## Honest tradeoff

These are the web UI's internal endpoints, not a versioned public
contract: an instance upgrade can move them. The mitigation is that the
instance is open source and ours to patch, and the mocked suites pin the
request shapes so a drift shows up as a failing test, not a silent break.
