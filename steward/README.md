# Worf — the Spokbot data steward

**Worf** is Spokbot's security & privacy role: a local steward that lives on
the owner's desktop, holds private data in an age-encrypted vault, and performs
private-data tasks *on the desktop* for the crew — form fills, credential
presence checks, private-data entry, and policy checks on where private data
may be used — so crew agents never hold, see, or transmit the owner's values,
and never have to ask the owner to fill things out.

Named for Star Trek's security chief. The posture is the point.

## The contract

- **Never transmit values.** Worf acts only on the desktop and returns
  receipts — `done` / `blocked` / `needs-you` — plus metadata. No secret value
  appears in any response, log, file, or message. Ever.
- **Policy before retrieval.** Every request is decided by deterministic
  policy (requester role × data class × action) *before* any value is
  touched. Blocked means the vault was never read for that request.
- **Refusals are the feature.** Owner-only classes (`banking`, `tax-ids`) act
  only on owner-authenticated requests — including presence checks.
- **Audit everything, log metadata only.** An append-only audit log records
  timestamp, requester role, key name, class, action, decision, reason,
  result. An automated purity test proves no vault value appears in it.
- **It changes who types, not who authorizes.** The owner's authorization
  policy is data Worf enforces; Worf never edits its own policy.

## Layout

| Path | What |
|---|---|
| `stories/` | User stories with acceptance criteria (all four phases) |
| `src/worf-common.ps1` | Vault/token IO (in-memory only), audit writer, token compare |
| `src/worf-policy.ps1` | The deterministic policy skeleton (Phase 1) |
| `src/worf-server.ps1` | The steward service: minimal HTTP over TcpListener, bound to localhost + tailnet only |
| `src/worf-call.ps1` | Desktop-side client; reads tokens locally, prints receipts |
| `src/worf-setup-tokens.ps1` | One-time creation of Worf's crew/owner API tokens (age-encrypted, values never shown) |
| `src/worf-init-registry.ps1` | Builds the data-class registry from vault key *names* |
| `config/` | Example policy + registry files (synthetic key names) |
| `tests/worf-tests.ps1` | BDD/TDD suite written from the stories' acceptance criteria |

## Phase 1 install (owner's desktop, Windows + PowerShell 5.1)

1. Copy `src/*.ps1` to `%USERPROFILE%\data-steward\bin\` and the tests to
   `%USERPROFILE%\data-steward\tests\`.
2. Copy `config/policy.example.json` to `%USERPROFILE%\data-steward\state\policy.json`.
3. Run `worf-setup-tokens.ps1` (creates `state\worf-tokens.age`, encrypted to
   the same recipient as the existing agent-vault; the vault itself is not
   modified).
4. Run `worf-init-registry.ps1` (creates `state\data-classes.json` from the
   vault's key names).
5. Register a scheduled task (interactive logon, limited run level) running
   `worf-server.ps1`, and start it.
6. Run `tests\worf-tests.ps1` — expect all green.

## API

- `GET /health` → `{ status, service, version }` (metadata only, no auth).
- `POST /request` with header `X-Worf-Token` and JSON body
  `{ action, key, target }`:
  - `presence_check` → receipt with `present: true/false` (registered keys
    only; owner-only classes require the owner token).
  - `fill_on_desktop` with `target: "dry-run"` (full policy + retrieval path,
    value discarded) or `target: "focused-window"` (types the value into the
    focused window of the owner's desktop session via SendKeys).
  - `list_classes` → data classes with their key names.

## What is NOT in this repo

Live deployment data: the real data-class registry (real key names), the
owner's policy instance, audit-log contents, tokens, desktop paths or
usernames beyond generic examples, and — obviously — any secret value. Tests
use synthetic fixtures (`EXAMPLE_*` keys) for everything except the clearly
labelled live checks, which reference only a vault self-test key by name.

## Roadmap

Phase 2: credential sync (Brave password-store watcher via same-user DPAPI;
iCloud Passwords export-assisted import). Phase 3: full policy engine —
data class × purpose × requester-is-owner, governing-law checks, local LLM
advisor that proposes field mappings but never decides. Phase 4: Spokbot
packaging — Worf as a named role in the per-role model system, shipped-default
local model only, crew routing for secure/privacy tasks.
