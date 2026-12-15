# worf-mcp - Worf's MCP interface (US-DS-25)

An MCP server (stdio transport, zero-dependency Node) that wraps the Worf
steward's action surface so any MCP client can hand secure data handling
to Worf. Design axiom (Jesse, Dec 8, 2026): other AIs hand the operation
to Worf; Worf performs it locally; the AI receives outcomes and metadata
ONLY. Worf is the hands, never the window.

- No tool returns a stored password or a TOTP seed. Ever.
- No tool returns a one-time code: `worf_fill_totp` generates the code
  inside the steward and types it in place on the desktop, returning
  only the outcome and the seconds left in the code's window. (The
  owner's direct desktop `worf-call.ps1 -Action totp_code` is unchanged;
  it is not part of the MCP surface.)
- The one credential-shaped value ever returned is a NEW client
  credential in the `worf_register_client` issuance receipt, handed once
  to the owner-tier caller who issued it.

## Tools

Metadata tier (any valid Worf credential): `worf_health`,
`worf_list_keys`, `worf_presence_check`, `worf_feature_toggles`,
`worf_list_clients`.

Owner tier (owner-level credential required, enforced by this server
AND by the steward): `worf_fill`, `worf_fill_totp`, `worf_import`,
`worf_guided_export`, `worf_feature_toggle_set`, `worf_register_client`,
`worf_revoke_client`.

Deliberately NOT exposed over MCP: `totp_code` (replaced by
`worf_fill_totp`, see above), `list_inventory` / `verify_inventory_entry`
(banking stays owner-at-desktop), `register_inventory_entry` (stays
with the desktop tooling and GUI).

## Authentication

- The caller's credential comes from the `WORF_MCP_TOKEN` environment
  variable only - never a command-line argument, never hard-coded,
  never logged.
- Every call is validated against the steward on that call; the steward
  resolves credentials fresh from its stores per request, so revoking a
  client takes effect on the very next call. There is no cached
  "logged in" state.
- Authorized clients: each approved AI gets its OWN credential (identity
  + tier) in Worf's encrypted authorized-clients store
  (`state\clients.age`). The owner registers and revokes clients with
  `worf_register_client` / `worf_revoke_client` (or the GUI's Authorized
  AIs panel); the steward's audit names the client id on every call.
  Worf's legacy crew/owner tokens remain the owner's built-in
  credentials.
- Failure behavior: 5 consecutive authentication failures lock the
  server out for 60 seconds, doubling per lockout to a 300-second cap;
  a successful call resets the count. Every call outcome is appended to
  `logs\worf-mcp-audit.jsonl` as `{ ts, tool, outcome }` - no token
  fragments, no values, no personal info.
- Transport: stdio only. The server opens no network listener.

## Connect a client

The server runs on the desktop, beside the steward
(`C:\Users\stay\data-steward\bin\worf-mcp\server.js`, Node v22). The
owner issues the client's credential first (register_client above, or
the GUI), then places it in that client's MCP config environment:

```json
{
  "mcpServers": {
    "worf": {
      "command": "C:\\nvm4w\\nodejs\\node.exe",
      "args": ["C:\\Users\\stay\\data-steward\\bin\\worf-mcp\\server.js"],
      "env": { "WORF_MCP_TOKEN": "<the credential issued for this client>" }
    }
  }
}
```

The credential is shown as a placeholder here on purpose: real
credentials live only in the encrypted clients store and in the
receiving client's own config, never in documentation or logs.

## Files

- `server.js` - the MCP server (this directory, deployed to
  `bin\worf-mcp\` on the desktop).
- `worf-mcp-helper.ps1` - feature-toggle bridge: calls the US-DS-21
  functions in `worf-common.ps1`, the same code the GUI uses.
- Guided-export runs started through MCP write their JSON state lines
  to `logs\worf-mcp-guided-<timestamp>.jsonl`; the current run's path
  is kept in `logs\worf-mcp-guided-current.txt` for the status action.
