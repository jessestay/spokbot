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
| `src/worf-guided-export.ps1` | Drives Brave's own password export for the owner (US-DS-23): opens Brave at the Password Manager settings page over CDP, clicks Download file, then watches the download folder and hands the file to the US-DS-19 import. The Windows authentication prompt is a hard stop — Worf never types, stores, or bypasses the owner's OS credential. Non-interactive, JSON state lines on stdout; this is the entry point the GUI installer checkbox invokes |
| `src/worf-import-export.ps1` | Imports a password export the owner personally produced (US-DS-19): format-detect, never-overwrite store via the vault, registry rebuild + presence proof, plaintext destroyed on success; also imports one-time-code seeds (US-DS-22) as `totp`-class keys |
| `src/worf-common.ps1` (TOTP) | RFC 6238 code generation + otpauth parse/build helpers live with the shared helpers (US-DS-22); the `totp_code` action in `worf-server.ps1` uses them |
| `src/worf-common.ps1` (clients) | The authorized-clients store (US-DS-25): per-AI credentials (id, display name, tier) in their own age-encrypted store (`state\clients.age`), resolved fresh on every request so a revocation lands on the very next call; the audit `requester` names the client id |
| `src/worf-mcp/` | Worf's MCP interface (US-DS-25): a zero-dependency Node MCP server on stdio (`server.js`) wrapping the steward's action surface for AI clients, a feature-toggle helper (`worf-mcp-helper.ps1`, the US-DS-21 functions the GUI also uses), a guided-export launcher (`worf-mcp-guided-launcher.ps1`), and its own README with the client config snippet. No tool returns a value or a one-time code — `worf_fill_totp` fills the code in place |
| `src/worf-init-bank-inventory.ps1` | One-time population of the banking inventory store from an entries file (counts only printed; input deleted on request) |
| `config/` | Example policy, registry, bank-inventory, and metadata-inventory files (synthetic fixtures) |
| `tests/worf-tests.ps1` | BDD/TDD suite written from the stories' acceptance criteria |
| `tests/worf-import-tests.ps1` | BDD/TDD suite for credential intake (US-DS-19/US-DS-20), with `us-ds-19-export-import.feature` and `us-ds-20-register-at-use.feature` as the scenario files; live layer uses fake `.test` entries and cleans up after itself |
| `tests/worf-totp-tests.ps1` | BDD/TDD suite for one-time codes (US-DS-22), with `us-ds-22-totp.feature` as the scenario file; TOTP math proven against the RFC 6238 vectors at fixed times, live layer uses fake `.test` entries and cleans up after itself |
| `tests/worf-guided-export-tests.ps1` | BDD/TDD suite for the guided export (US-DS-23), with `us-ds-23-guided-export.feature` as the scenario file; the launch test stops at the export page with the button present (no test clicks Download file or produces a real export), the watch layer uses fixture CSVs and cleans up after itself |
| `tests/worf-mcp-tests.ps1` | BDD/TDD suite for the MCP interface (US-DS-25), with `us-ds-25-mcp-interface.feature` as the scenario file and `worf-mcp-driver.mjs` as the stdio scenario driver: handshake + exact tool list, tier refusals on both sides, the client register → use → revoke lifecycle, a no-see scan of every tool response against real test values and generated codes, lockout after repeated auth failures, and log purity across the audit, server, and MCP logs |
| `src/Install-Worf.ps1` | The Worf installer / upgrader (US-DS-29): lays down the program files from the source tree, seeds state only where missing (an upgrade never overwrites owner state), registers the `Worf-DataSteward` task and restarts the service onto the new files, creates the GUI Start Menu shortcut when `worf-gui-open.ps1` is present, and registers the per-user (HKCU) Add/Remove Programs entry with DisplayVersion read from the live service's `/health`. Idempotent — running it again is the upgrade path. `-RunGuidedExport` is the switch the GUI install checkbox passes |
| `src/Uninstall-Worf.ps1` | The Worf uninstaller (US-DS-29): removes the task, shortcut, program files, and the Add/Remove Programs entry. The default mode preserves the vault and state; `-Purge` removes them too, and the mode that ran is printed plainly. Pointed at the live install root it refuses unless the run carries `-ForceLive` or arrives through the Add/Remove Programs entry itself (`-FromArp`) |
| `tests/worf-installer-tests.ps1` | BDD/TDD suite for the installer (US-DS-29), with `us-ds-29-installer.feature` as the scenario file; the full install → ARP read-back → re-install → preserve-uninstall → purge-uninstall cycle runs against a throwaway root with its own task name, port, and test entry, and the live layer is read-only plus the live-root refusal — the suite never uninstalls the live install |
| `app/` | The Worf native desktop app (US-DS-30): one C# WinForms source file (`WorfApp.cs`) plus `build-worf-app.ps1`, which compiles it with the in-box .NET Framework `csc.exe` — no SDK download, no package restore, and the built exe is never committed. A front-end to Worf's localhost stack under the owner token (launched by `src/worf-app-open.ps1`, which decrypts the token from the existing token store in memory); no reveal path exists in the app and values are never displayed. The web GUI remains available beside it |
| `src/Install-WorfApp.ps1` / `src/Uninstall-WorfApp.ps1` | The app's companion installer pair (US-DS-30, in the US-DS-29 pattern): the installer lays the app source into `<Root>\app`, builds `bin\WorfApp.exe` on the machine, and creates the Desktop + Start Menu shortcuts, under Worf's existing Add/Remove Programs entry; the uninstaller removes the shortcuts and the app's program files only — it never touches the vault, Worf's state, or the service, in any mode |
| `tests/worf-app-tests.ps1` | BDD/TDD suite for the native app (US-DS-30), with `us-ds-30-native-app.feature` as the scenario file: unit rails on the source (no reveal route, no direct vault access, no browser launch anywhere), a sandbox install/uninstall cycle against a throwaway root, and a live layer that drives the installed app against the real steward — add/edit/delete of fake `APP_TEST_*` entries, a restored feature-toggle round-trip, a one-time code recorded by length only — with purity scans over the app log and audit log |

## Phase 1 install (owner's desktop, Windows + PowerShell 5.1)

Packaged route: run `src/Install-Worf.ps1` (US-DS-29) — it performs
steps 1 and 5 below, seeds step 2 only when the file is missing,
restarts the service onto the new files, and registers Worf in
Add/Remove Programs; `src/Uninstall-Worf.ps1` removes it (vault and
state preserved unless `-Purge`). The manual steps it automates:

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
  - `list_inventory` → the banking inventory (owner token only — listing is
    owner-only too; see below), plus any registered metadata entries under
    `registered_entries`.
  - `verify_inventory_entry` with `entry` (and optionally `masked_id`) →
    owner verification of one inventory entry (banking or registered).
  - `register_inventory_entry` with `key`, `class`, and registration
    metadata (`name`, `account`, `location`, `basis`, `basis_subject`,
    `consent_source`, `jurisdiction`) → metadata-only registration of an
    item whose value lives outside the desktop vault (see below). Any
    value-like field in the payload is refused by name and never stored.
  - `fill_totp` with `key`, `target` → generates the current one-time
    code for a `totp`-class key and types it in place, exactly like
    `fill_on_desktop` (US-DS-25). Owner-only. The response carries the
    outcome and `seconds_remaining` — never the code.
  - `list_clients` → authorized AI clients (US-DS-25): id, name, tier,
    and timestamps. Metadata only — never a credential.
  - `register_client` with `name`, `tier` → issues a new per-AI
    credential (owner-only). The credential is returned **once**, in
    this receipt; it is stored encrypted and never shown again.
  - `revoke_client` with `client` → flags a client revoked (owner-only);
    its credential stops resolving on the very next request.

## The bank vault (Phase 2 slice — US-DS-13…17)

Alongside the login vault, Worf keeps a **banking inventory**: a structured
list of the owner's financial institutions in its own age-encrypted store
(`state\bank-inventory.age`, same recipient, separate file). It exists so
Worf — and only the owner — knows what accounts exist:

- **Named institutions only.** Entries come from the owner's own records,
  never from scanning a drive. **No full account numbers anywhere**: an
  entry's identifier is a last-4, or "not yet captured" until the owner
  supplies it during verification. The store's writer refuses anything
  longer than 4 digits.
- **Every entry records its basis and jurisdiction.** Vaulting is not
  limited to the owner's own data: the basis is `owner`, `dependent` (a
  parent/guardian may lawfully vault their children's data), or
  `delegated-consent` (with the consent source named). The governing law is
  the **data subject's local law**, recorded as the entry's jurisdiction.
  An entry without a basis or jurisdiction cannot be written — fail closed.
- **Owner-only, including listing.** `list_inventory` and
  `verify_inventory_entry` act only on owner-authenticated requests; a crew
  request is `blocked / owner_only_class` and the store is never opened for
  it (the audit entry records `retrieved: false`).
- **Verification is the owner's deliberate act.** Entries start
  `UNVERIFIED`. Verifying confirms an entry and may record its last-4; a
  conflicting last-4 is refused (`identifier_mismatch`) — verification
  confirms, it never silently overwrites.
- **Purity extends to the new store.** The test suite re-proves the Phase 1
  guarantee with the inventory live: zero vault values in logs or receipts,
  and no entry's masked identifier appears as a standalone token in the
  audit or server logs.

## The registration path (US-DS-18)

Some credentials live outside the desktop vault by design — a login held
only in Muse's Secure Vault, for instance. So that Worf's picture of what
exists stays current (the owner's rule: every new account or credential is
loaded into Worf in the same job that creates it), `register_inventory_entry`
records a **metadata-only** entry in a third age-encrypted store
(`state\metadata-inventory.age`, same recipient, same write pattern):

- **The entry stores the location of the value, never the value**: key
  name, data class, account identifier (metadata), a location descriptor
  (e.g. "Muse Secure Vault (make.com)"), the vaulting basis and
  jurisdiction (same doctrine as the banking inventory), and a status that
  always starts `UNVERIFIED` — verification is the owner's separate act,
  via the same `verify_inventory_entry` action.
- **Value-like fields are refused by name.** The payload is screened before
  anything is built: a field named like a password, secret, token,
  credential, or full account number returns `blocked /
  value_field_rejected`; any other non-metadata field returns `blocked /
  unexpected_field`. The submitted value is never read into a variable,
  stored, or logged. The store's writer re-validates every entry against
  the metadata schema, so no code path can persist a value field.
- **Policy is unchanged in shape.** The decision is made on the requested
  class: the class must exist, and owner-only classes require the owner
  token; crew may register into crew classes (e.g. `logins`). Registering
  never edits policy, the class list, or owner-only designations, and a
  duplicate key is refused (`already_registered`) — registration never
  silently overwrites.
- **Registered keys join the steward's picture.** Their key names merge
  into the in-memory registry at startup (the registry file itself stays
  the owner-managed list of vault keys), so `list_classes` shows them,
  `presence_check` answers `present: true` for them (the item exists under
  Worf's governance; its value lives elsewhere), and the owner reads the
  entries back via `list_inventory`'s `registered_entries`.

## The MCP interface and authorized AI clients (US-DS-25)

Worf's purpose, in the owner's words: other AI models — cloud models
included — hand secure data handling to Worf so they never have to see
or get access to the data, and Worf works only for approved, authorized
AIs. **Worf is the hands, never the window.**

- **Per-AI allowlist.** Each authorized AI gets its own issued
  credential (identity + tier: `crew` or `owner`) in the encrypted
  authorized-clients store — not one shared token. The owner lists,
  adds, and revokes clients (`list_clients` / `register_client` /
  `revoke_client`, mirrored by the GUI's Authorized AIs panel); the
  store is read fresh on every request, so revocation is immediate,
  and audit lines name the client id, never its credential. Worf's
  legacy crew/owner tokens remain the owner's built-in credentials.
- **The no-see principle governs every MCP tool.** Fill returns
  confirmation, import returns counts, list/presence return metadata.
  There is no code-returning MCP tool at all: `worf_fill_totp`
  generates the one-time code inside the steward and types it in
  place, returning only the outcome and the seconds left in its
  window. (The owner's direct desktop `totp_code` is unchanged — it
  is not part of the MCP surface.) A suite test drives every tool
  with real test keys and scans every response for the stored value
  and for generated codes; neither may appear.
- **Tiered authorization on both sides.** Metadata tools accept any
  valid credential; tools that use or move credential material or
  change state require the owner tier. The MCP server refuses a crew
  credential first (`owner_tier_required`); the steward independently
  refuses too (`owner_required`). The credential travels only in the
  client's `WORF_MCP_TOKEN` environment variable — never a command-line
  argument, never logged. Five consecutive auth failures lock the
  server out (60s, doubling to a 300s cap). Transport is stdio only;
  the server opens no network listener.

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
