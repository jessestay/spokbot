# Data Steward stories — Worf, Phase 3 addendum: the management GUI

Jesse's direction (Dec 8, 2026, 22:10 MST): Worf gets a management GUI —
a local page where the owner can run Worf's features (the export import,
register-at-use), add and edit passwords and other secure data, delete
entries, turn features on and off, and see Worf's status and audit trail.

Design agreements for this build (same discipline as every Worf phase):

- **The GUI rides Worf's existing stack.** It is a localhost web UI served
  by a companion process beside the steward service, not a parallel
  system: reads go through the steward service (`list_classes`,
  `presence_check`, `list_inventory`, `/health`) under Worf's existing
  token auth (owner token), and writes go through the vault's own scripts
  (`agent-vault/bin/set-secret.ps1`, `worf-init-registry.ps1 -Force`
  rebuild, service restart, `presence_check` proof — the Register-WorfWyze
  pattern proven in US-DS-20). The GUI never edits `secrets.env.age` or
  `data-classes.json` directly; class changes and vault removal go through
  governed helper scripts (`worf-set-class.ps1`, `remove-secret.ps1`) that
  validate and write atomically.
- **Localhost only.** The GUI binds 127.0.0.1 and nothing else — stricter
  than the steward service (which also binds the tailnet). Every API call
  requires a credential: Worf's owner token, or the per-launch GUI key the
  opener script carries (itself stored age-encrypted, like every Worf
  store). An unauthenticated request is refused.
- **Values stay masked.** The entries list never carries a value. A value
  is shown only after an explicit per-item reveal click, is fetched
  through the vault's own read path (`get-secret.ps1`) inside the GUI
  process, and is never written to any log — the reveal itself is audited
  as metadata only, and the suite's purity check re-proves that no value
  reaches the audit log, the GUI log, or any test output.
- **Feature toggles are real.** Toggle state persists in
  `state/features.json`. The steward service reads it on every
  `fill_on_desktop` request: a disabled fill feature is refused with
  `blocked / feature_disabled` before the vault is opened. The GUI
  likewise refuses a disabled export-import run and a disabled
  register-at-use add, with the same reason. Toggling takes effect
  without a service restart.
- **The import is invoked, not reimplemented.** The GUI runs
  `worf-import-export.ps1` (US-DS-19) as a child process — dry-run first
  (counts and site names only), then the real run on the owner's explicit
  click — and shows its report verbatim.

---

## Phase 3 addendum — Management GUI

### US-DS-21 — Manage Worf from a local GUI — 13 pts

As the data owner, I want a management GUI for Worf on my own desktop, so
that I can see every credential Worf governs, add and edit entries, run
the export import, and turn Worf features on and off — without a command
line, and without any value ever being exposed beyond my own screen on my
own machine.

Acceptance criteria:

- Given the GUI is running, When I open its page in a browser on the
  desktop, Then it serves on 127.0.0.1 only (no other bind address) and
  shows Worf's health, version, registered key count, and feature states.
- Given a request to the GUI's API with no credential or a wrong
  credential, When it arrives, Then it is refused (401) and nothing is
  read or written; Given the Worf owner token or the per-launch GUI key,
  Then the same request succeeds.
- Given the entries view, When it loads, Then every registered key is
  listed with its class, its metadata (account / location / status where
  registered), and its presence — and no secret value appears anywhere in
  the response.
- Given an entry in the list, When I click its reveal control, Then the
  value is shown for that item only, an audit line records the reveal as
  metadata (key name, no value), and neither the audit log nor the GUI
  log contains the value.
- Given the add form, When I submit a new key with a class and a value,
  Then the value is stored through the vault's own write path, the
  registry is rebuilt through Worf's intake without losing any existing
  key's class, the service is restarted, and a `presence_check` proves
  the new key before the GUI calls it added.
- Given an existing entry, When I replace its value, Then the new value
  is stored through the same vault write path and verified by a
  length-only read-back; the old value no longer reads back.
- Given an existing entry, When I edit its class, Then the change goes
  through the governed class helper (validated against the policy class
  list), the service is restarted, and the entries list shows the new
  class. When I edit its account / location / name metadata, Then the
  change lands in the metadata store through Worf's own inventory write
  functions.
- Given an entry, When I delete it and confirm the deletion in the UI,
  Then the value is removed from the vault through the vault-pattern
  removal helper, the key leaves the registry, any metadata entry for it
  is removed, and a `presence_check` no longer finds it. Without the
  confirmation, nothing is deleted.
- Given the import panel, When I enter the path of an export file I
  produced and run the dry-run, Then the GUI invokes the import script's
  dry-run and shows its counts-and-sites report, and the file is left in
  place. When I then run the import, Then the script's own report is
  shown (imported / skipped counts; the plaintext file destroyed on full
  success, per US-DS-19).
- Given a feature toggle (export-import, register-at-use,
  fill-on-desktop), When I turn it off, Then the state persists in
  Worf's feature state file and the corresponding action is refused with
  a clear `feature_disabled` message — for fill, refused by the steward
  service itself before the vault is opened — and When I turn it back
  on, Then the action works again, with no service restart needed for
  the toggle itself.
- Given the status panel, When it loads, Then it shows the steward
  service's health and version, the registered key count, the feature
  states, and the most recent audit events — metadata only, never a
  value.
- Given the whole suite's run, When its outputs and the logs are
  inspected, Then no fake test value appears in any of them (purity),
  and every fake entry the tests created has been removed — the desktop
  is left exactly as the tests found it, features all enabled.

TOTP addendum (scope added by Jesse, Dec 8, 2026, 22:24 MST — the
one-time-code build itself is a separate story; this is the GUI layer
only):

- Given an entry that holds a one-time-code seed (its class is `totp`,
  or its key follows the seed convention `<LABEL>_TOTP`), When the
  entries view loads, Then the entry is listed with its class like any
  other — but its value cell never shows a masked seed, and the entry
  has NO reveal action: a reveal request for a seed is refused by the
  GUI (`totp_seed_not_revealable`) before the vault is read. A seed is
  never displayed, anywhere, ever.
- Given a TOTP entry, When I click its "Get code" control, Then the GUI
  asks the steward service for the current code (the `totp_code`
  action) and shows the returned code with its seconds-remaining in
  the live page only — the code is never written to the audit log, the
  GUI log, or any file.
- Given the `totp_code` action is not yet live in the steward service,
  When I click "Get code", Then the GUI passes the service's refusal
  through plainly (the wiring is complete; the pairing goes live when
  the one-time-code build ships), and the GUI's mocked-action tests
  cover the success shape in the meantime.

Guided-export addendum (scope added by Jesse, Dec 8, 2026, 22:27 MST —
the guided Brave export itself is a separate build; this is the GUI
layer only):

- Given the import panel, When I click "Export from Brave", Then the
  GUI invokes the guided-export build (its script
  `worf-guided-export.ps1` when present, started detached so the page
  stays responsive; otherwise the steward service's `guided_export`
  action) and surfaces its progress as it runs — the
  waiting-for-authentication state, the export file detected, the
  dry-run / imported / skipped counts, and the plaintext file
  destroyed. The GUI never drives Brave itself and never touches the
  Windows credential prompt: that step is the owner's alone, by design.
- Given the guided-export build is not yet live, When I click the
  button, Then the GUI answers plainly that it is unavailable
  (`guided_export_unavailable`) — the wiring is complete, and the
  GUI's tests cover the full progress flow against a stand-in script
  that prints the flow's progress lines.
- Given the export-import feature toggle is off, When I click "Export
  from Brave", Then the GUI refuses with `feature_disabled`, like
  every other import path.

Setup-checkbox addendum (scope added by Jesse, Dec 8, 2026, 22:29 MST):

- Given the GUI's first run (setup not yet completed), When the page
  loads, Then a "Finish setup" panel offers ONE checkbox, labelled
  "Run the Brave passwords export when setup finishes (you will be
  asked for your Windows password once, by Brave)". When I finish
  setup with the box checked, Then the guided export is invoked as
  the first run and its progress surfaces in the page. When I finish
  with the box unchecked, Then setup completes without it, and the
  "Export from Brave" button remains available in the GUI.
- **Default decision: the checkbox ships UNCHECKED (opt-in).** Reason:
  the guided export ends in a Windows password prompt, and an install
  must never surprise the owner with a credential prompt he did not
  just agree to — an unexpected password prompt is one the owner
  should refuse, and setup must not train the opposite habit. The
  cost of defaulting off is one click on a clearly labelled button
  that stays in the GUI; the cost of defaulting on is a password
  prompt arriving unchosen. Jesse framed this as an option the user
  chooses; the checkbox is presented clearly at install, and the
  choice (either way) persists in `state/setup.json`.
- **Packaging split (Jesse, Dec 8, 2026, 23:00 MST):** the installer
  itself (Install-Worf.ps1 / Uninstall-Worf.ps1, Add/Remove Programs
  registration, its `-RunGuidedExport` switch) is a separate build.
  This GUI's setup flow is not an installer, so the checkbox lives in
  the GUI's first-run setup panel and invokes the guided-export
  action directly, per the criteria above. The GUI build ships no
  install/uninstall scripts and no ARP registration.

Authorized AIs addendum (scope added by Jesse, Dec 8, 2026, 23:03 MST —
the MCP interface itself is a separate build; this is the GUI layer
only):

- Given the Authorized AIs panel, When it loads, Then every AI client
  on Worf's allowlist is listed with its name, tier, status, issued
  date, and last-used time — and NO credential value ever appears:
  the GUI projects store records to display-safe fields (id, name,
  tier, status, issued_at, last_used) before anything reaches the
  page, so even a store record that carried credential material could
  not leak it through this panel.
- Given the panel, When I approve a new AI (name + tier: standard or
  owner), Then a record is added to the authorized-clients store
  (`state/authorized-clients.json`) with status active; the client's
  credential itself is issued from Worf's existing token store by the
  MCP build — the GUI never creates, sees, or displays it. When I
  revoke an AI, Then its record's status becomes revoked and the
  revocation is audited as metadata.
- Given the MCP build has not created the store yet, When the panel
  loads, Then it says the store is not live yet; an approve attempt
  is refused plainly (`clients_store_unavailable`) — the GUI never
  invents the store, because the MCP build owns its shape and the
  credential issuance that goes with a real approval. The GUI's
  approve/revoke wiring is covered by tests against a seeded
  stand-in store in the documented shape ({ clients: [ { id, name,
  tier, status, issued_at, last_used } ] }).
