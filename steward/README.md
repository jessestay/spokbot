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
- **Worf holds no passwords (Dec 15, 2026 — US-DS-33…US-DS-38).** The
  credential-delegation design: website logins live in the browser's
  own store and are entered by its native default autofill under
  Worf's direction (browser-agnostic; no Worf component reads a
  browser's credential database); a missing login or a stalled
  autofill is a full stop. Non-browser secrets live in the OS
  credential vault, fetched by name at the moment of use. Revocable
  scoped tokens beat account passwords. The registry is names-only
  with a recorded home kind per credential, and Worf's own password
  store is being retired entry by entry (`worf-retire-store.ps1`);
  the vault remains for non-credential private data (the banking
  inventory). US-DS-32's auto-delete survives for store-held keys;
  externally-held credentials are flagged in the registry instead.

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
| `src/worf-os-vault.ps1` | The OS credential vault library (US-DS-35): Windows Credential Manager / macOS Keychain / Linux Secret Service behind one fetch-by-name abstraction |
| `src/worf-browser-signin.ps1` | Desktop driver for a delegated sign-in (US-DS-33/34): navigate, let native autofill act, report the observed probe state to Worf |
| `src/worf-retire-store.ps1` | Store-retirement driver (US-DS-38): migrates one key to its registered home (OS vault unattended; browser/token homes refuse as interactive steps) |
| `src/worf-init-bank-inventory.ps1` | One-time population of the banking inventory store from an entries file (counts only printed; input deleted on request) |
| `config/` | Example policy, registry, bank-inventory, and metadata-inventory files (synthetic fixtures) |
| `tests/worf-tests.ps1` | BDD/TDD suite written from the stories' acceptance criteria |
| `server/` | Phase 5: Worf on the Oracle server + the proactive security watch (see `server/README.md`) |
| `stories/server-watch-stories-2026-12-03.md` | Phase 5 stories US-DS-19…US-DS-24 with acceptance criteria |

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

## Phase 5 — Worf on the server: proactive security watch (US-DS-19…24)

Worf also runs on the Oracle server (the box hosting staynalive.com) as a
systemd service under the `ubuntu` user, with a new capability set: a
**proactive security watch** that scans the machine and its code on a
6-hour timer and detects attacks from its logs. The watch covers HTTP
exposure of the attacker probe set, sensitive-file permissions, pending
security updates, unexpected public ports, static code flaws in the
WordPress custom code and Worf's own code (hardcoded secrets by keyword
class only — never the literal), and log-based attack detection (probe
bursts, SSH brute force). Every run produces a structured findings
report, delivered to a configurable LLM target — Muse by default,
Spokbot or another endpoint by config — because **Worf detects and
reports; the receiving LLM fixes**. A clean run still produces a
"no findings" report and a run record. Full detail: `server/README.md`.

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
