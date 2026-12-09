# Data Steward stories — Worf, Phase 4: the MCP interface

Jesse's direction (Dec 8, 2026, 23:00 MST): "Perhaps an MCP interface as
well so any ai can interact easily with it." Sharpened the same evening
(23:01 MST): "Along with proper auth as secure as possible so that can
happen securely." And the purpose, confirmed verbatim (23:03 MST):

> "the whole point is for other ai models and cloud models to be able to
> hand over secure data handling to worf so they never have to see or get
> access to the data. And worf only works for approved and authorized ais
> that ask for such."

## The design axiom (US-DS-25)

**Worf is the hands, never the window.** An AI client hands Worf an
operation; Worf performs it locally, on the desktop, inside its own
policy and audit rails; the client receives outcomes and metadata ONLY.
No MCP tool returns a stored password, a TOTP seed, or a generated
one-time code. A fill types the value (or the code) in place on the
desktop; the value itself never crosses the MCP boundary. The owner's
direct desktop calls (worf-call.ps1, the GUI) are unchanged by this
story — the axiom governs the MCP surface, which exists for OTHER AIs.

**Worf serves only owner-approved AIs.** There is no shared token for
everyone. Each authorized AI client holds its OWN issued credential
(identity + tier) in Worf's authorized-clients store, an extension of
Worf's existing token/policy system built by this story (the Phase 1
token file holds exactly two shared tokens — crew and owner — and
cannot name a client). The owner lists, adds, and revokes clients; a
revoked or unknown client is refused on every call. The steward resolves
a presented client credential to its identity on EVERY request (the
store is read fresh per request — no cached "logged in" state that can
outlive a revocation), and the audit log's requester field names that
client identity. A credential is a value: it is never logged, never
returned by any list, and appears exactly once in the system's life —
in the issuance receipt handed to the owner-tier caller who created it.

---

## US-DS-25 — MCP interface with per-client authorization — 8 pts

As an owner-approved AI client, I want to drive Worf's credential
operations over MCP (stdio), so that I can hand secure data handling to
Worf — fills, one-time codes, imports, feature toggles, client
administration — without ever seeing or receiving the data itself, under
my own issued credential that the owner can revoke at any time.

### Acceptance criteria

**Protocol and tools**

- Given an MCP client connected over stdio, when it sends `initialize`
  and `tools/list`, then the server answers the handshake and lists
  exactly these tools: `worf_health`, `worf_list_keys`,
  `worf_presence_check`, `worf_fill`, `worf_fill_totp`, `worf_import`,
  `worf_guided_export`, `worf_feature_toggles`,
  `worf_feature_toggle_set`, `worf_list_clients`,
  `worf_register_client`, `worf_revoke_client`. There is NO
  `worf_totp_code` tool (see the no-see criteria).
- Given a tool call, when Worf's underlying action succeeds, then the
  response carries the action's receipt fields (outcome + metadata)
  only; when it is refused, the response is a tool error naming the
  refusal reason and nothing else happens.

**The no-see principle**

- Given any MCP tool, when it is called, then no response contains a
  stored password value, a TOTP seed, or a generated one-time code —
  asserted by a test that drives EVERY tool against real (fake) test
  keys and scans every response for the stored values and for the
  current generated code.
- Given an AI client that needs a one-time code entered, when it calls
  `worf_fill_totp`, then Worf generates the code in-process and fills
  it in place on the desktop (same targets as `fill_on_desktop`:
  dry-run, focused-window), returning only the receipt and
  `seconds_remaining`. The code is never in the response.
- No code-returning MCP tool ships — not even disabled behind a toggle.
  A disabled-but-present code path is still a code path that returns
  codes; the fill-in-place tool covers the workflow inside the axiom.
  The owner's direct `totp_code` action (US-DS-22) is untouched.
- Fill operations return confirmation, never values; import returns
  counts, never contents; list/presence return metadata, never values.

**Authentication — no unauthenticated access**

- Given a tool call with no credential configured, a wrong credential,
  or a revoked client's credential, when the call reaches the server,
  then it is refused with a clean `unauthenticated` error and nothing
  else happens.
- The server validates the presented credential against Worf's existing
  auth on startup AND on every call: service-backed tools forward the
  client's own credential to the steward, which resolves it per request
  (client identity + tier) and enforces policy itself; script-backed
  tools (import, guided export, toggle set) are preceded by a
  validation probe call in the same request. No tier or identity is
  cached between calls.
- The credential travels only in the server's environment
  (`WORF_MCP_TOKEN`) — never as a command-line argument (visible in
  process listings), never hard-coded, never logged.

**Tiered authorization**

- Metadata tier (any valid credential, crew or owner): `worf_health`,
  `worf_list_keys`, `worf_presence_check`, `worf_feature_toggles`
  (read), `worf_list_clients`.
- Owner tier (the credential must resolve to the owner role — the
  owner's own owner token, or a client issued at the owner tier):
  `worf_fill`, `worf_fill_totp`, `worf_import`,
  `worf_guided_export`, `worf_feature_toggle_set`,
  `worf_register_client`, `worf_revoke_client`.
- Given a crew-tier credential calling an owner-tier tool, then the
  call is refused with `owner_tier_required` BEFORE the operation
  runs, and the refusal is tested. For `fill_totp`, `register_client`,
  and `revoke_client` the steward ALSO refuses a crew role itself
  (policy reason `owner_required`) — the tier is enforced on both
  sides of the MCP boundary.

**The allowlist — authorized clients (store extension)**

- The authorized-clients store is a new age-encrypted store beside the
  existing ones (`state\clients.age`, same recipient, same write
  pattern as the banking/metadata inventories). An entry records:
  client id, display name, tier, the issued credential, created_at,
  revoked flag + revoked_at, last_used_at. A missing store is an empty
  allowlist; an unreadable store fails closed for client credentials
  (the owner's own crew/owner tokens are unaffected).
- `register_client` (owner tier): creates a client with a freshly
  generated credential (256-bit random), persists the store, and
  returns the credential ONCE in the issuance receipt, together with
  the client id, name, and tier. If the store write fails, no
  credential is returned.
- `list_clients` (metadata tier): returns id, name, tier, created_at,
  revoked, last_used_at for every client — never a credential.
- `revoke_client` (owner tier): marks the client revoked and persists;
  from the next request onward its credential resolves to nothing.
  Revoking an unknown id is refused `client_not_found`; revoking an
  already-revoked client is a done no-op.
- The steward's audit entries for a client credential name the client
  id in the requester field; a successful client call updates the
  client's last_used_at (throttled to one store write per minute per
  client; a failed update never fails the request).

**Transport safety**

- stdio is the only transport that ships. The server opens NO network
  listener of its own. (Any future HTTP transport must bind 127.0.0.1
  only, require the bearer credential on every request, and ship
  disabled by default — recorded here as a constraint on future work,
  not built by this story.)
- The server runs on the desktop, beside Worf: it is spawned by the
  client's MCP configuration with the client's credential in the
  environment.

**Failure behavior**

- The steward service itself has NO lockout today (verified in
  worf-server.ps1: a blocked decision is audited and answered; nothing
  counts failures). The MCP server therefore STRENGTHENS the rail:
  after 5 consecutive authentication failures it refuses all tool
  calls with `locked_out` for 60 seconds, doubling on each further
  lockout (cap 300 seconds), without consulting the steward; a
  successful call resets the consecutive-failure count.
- Every authentication failure is written to Worf's audit log by the
  steward itself (the validation call IS a steward request: requester
  anonymous-or-client, action, decision blocked, reason
  unauthenticated) AND to the MCP server's own audit file
  (`logs\worf-mcp-audit.jsonl`) with tool name + outcome only. No token
  or token fragment, no value, and no personal information appears in
  either log (Jesse's log-hygiene rule, Dec 8, 2026, 22:57).

**Provisioning — how a client gets its credential**

- The owner (or an owner-tier client acting for the owner) calls
  `register_client` with a display name and tier; Worf generates the
  credential and returns it once. The owner places it in that AI's MCP
  client configuration as the `WORF_MCP_TOKEN` environment value —
  shown in every config snippet as a placeholder, never a real value.
  There is no second credential system: the allowlist store IS Worf's
  token system, extended.
- Client configuration (any MCP client on the desktop):

```json
{
  "mcpServers": {
    "worf": {
      "command": "C:\\nvm4w\\nodejs\\node.exe",
      "args": ["C:\\Users\\stay\\data-steward\\bin\\worf-mcp\\server.js"],
      "env": { "WORF_MCP_TOKEN": "<the credential Worf issued to this client>" }
    }
  }
}
```

**Deliberately NOT exposed over MCP**

- `totp_code` — would return a generated code; replaced by
  `worf_fill_totp` under the axiom (above).
- `list_inventory` / `verify_inventory_entry` — the banking inventory
  is owner-at-the-desktop material; its masked identifiers never leave
  through an AI surface.
- `register_inventory_entry` — metadata registration stays with the
  owner's desktop tooling and the GUI.
- Any tool that returns a stored value — none exists, none is added.

### Notes for the implementer (decisions taken, with reasons)

- Implementation is a zero-dependency Node server
  (`steward/src/worf-mcp/server.js`) speaking JSON-RPC 2.0 over stdio,
  invoking Worf's existing surface: service actions are called over the
  steward's own loopback API WITH THE CLIENT'S OWN CREDENTIAL (not via
  worf-call.ps1). Reason: worf-call substitutes its own stored
  crew/owner tokens, which would erase the client's identity from the
  audit and defeat revocation — a revoked client could keep acting on
  worf-call's tokens. Pass-through is what makes the allowlist real.
  Import and guided export remain script invocations (they are not
  service actions); feature toggles go through the US-DS-21 functions
  in worf-common.ps1 via a small helper script, the same code the GUI
  calls.
- Policy grows to version 5: the four new actions join the actions
  list; `owner_required` joins the reason vocabulary.
- The focused-window typing of `fill_totp` reuses the exact SendKeys
  path US-DS-05 shipped for `fill_on_desktop`; automated tests exercise
  the dry-run target only (typing into a live desktop mid-test-suite
  would hit whatever window has focus).
