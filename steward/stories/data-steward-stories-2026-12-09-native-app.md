# Data Steward stories — Worf, Phase 3 addendum: the native desktop app

Jesse's direction (Dec 9, 2026, 19:22 MST): "I want a windows desktop
app that runs worf. I don't want it to open in a browser. The browser
admin can also be a feature but I also want a native desktop
configuration app."

Design agreements for this build (same discipline as every Worf phase):

- **Native means native.** The app is a real Windows desktop
  application — its own window, taskbar presence, Desktop and Start
  Menu shortcuts — built in C# (WinForms) against the .NET Framework
  that ships with Windows and compiled with the in-box `csc.exe`, so
  the build needs no downloaded SDK and is reproducible from the repo
  source alone. It never opens, embeds, or shells to a browser. The
  web GUI (US-DS-21) stays exactly as it is, as a feature beside the
  app.
- **The app is a front-end, not a second Worf.** It talks to Worf's
  existing localhost stack under the owner token: the steward service
  (127.0.0.1:23911) and the management backend the web GUI serves
  (127.0.0.1:23912) — the same backend whose operations already route
  every write through the vault's own scripts, the governed class
  helper, the registry rebuild, the service restart, and the presence
  proof. The app implements no vault logic, reads no vault file, and
  edits no state file of its own. Host posture runs through
  `worf-posture.ps1` (US-DS-24) as a child process, the pattern the
  GUI already uses for its child scripts.
- **The token rides the existing store.** A launcher
  (`worf-app-open.ps1`, the `worf-gui-open.ps1` pattern) decrypts the
  owner token from `state\worf-tokens.age` in the owner's session and
  hands it to the app in memory (environment of the child process it
  starts). The app holds it in memory only: never written to disk,
  never logged, never displayed. Launched without the launcher, the
  app opens in a clearly-labelled unauthenticated state with every
  action disabled.
- **Stricter than the web GUI on values: no reveal, anywhere.** The
  web GUI has an audited per-item reveal; the app deliberately does
  not. No app feature returns or displays a stored password value —
  entries are metadata and masked placeholders only, and value fields
  exist solely for typing a new value in. The one display exception is
  a generated one-time code (US-DS-22): shown in the app window only,
  at the owner's own machine, exactly as the desktop `totp_code` call
  already returns it — and a code is never written to the app log, the
  audit log, or any file. TOTP seeds are never displayed, as ever.
- **Log purity extends to the app (US-DS-28).** The app's own log
  (`logs\app.log`) records timestamp, action, key name, and receipt
  only. The suite scans the app log and the audit log for the fake
  values it used and requires zero hits.
- **Packaging follows US-DS-29's pattern.** The app ships with a
  companion installer (`src\Install-WorfApp.ps1`) in the installer's
  own style — per-user, no administrator, idempotent, metadata-only
  receipt: it lays the app source into `<Root>\app`, builds
  `WorfApp.exe` from that source with the in-box compiler (no binary
  is committed to the repo), puts the launcher in `bin\`, and creates
  the Desktop + Start Menu shortcuts. The app rides Worf's existing
  Add/Remove Programs entry — it is part of the same program, not a
  second one. Its companion uninstaller (`src\Uninstall-WorfApp.ps1`)
  removes the shortcuts and the app's program files and nothing else:
  the vault, Worf's state, and the service are never touched, in any
  mode — the app half of removal is preserve-only by construction.
  (Install-Worf.ps1 itself is deliberately untouched by this build;
  folding the app step into its step list is a follow-up that changes
  one call site, not a design question.)

---

## Phase 3 addendum — Native desktop app

### US-DS-30 — Run Worf from a native Windows desktop app — 8 pts

As Jesse, I want a native Windows app to configure and run Worf, so
that managing my vault never requires a browser.

Acceptance criteria:

- Given Worf is installed, When I launch the app from its Desktop or
  Start Menu shortcut, Then a native Windows window opens (the app's
  own process and taskbar entry) and no browser window or tab is
  opened at any point.
- Given the app was launched through its launcher, When it starts,
  Then it holds Worf's owner token in memory, obtained from Worf's
  existing token store by the launcher — and the token appears in no
  file, log, or window the app produces. Given the app is started
  directly without the launcher, Then it shows an unauthenticated
  state and every action is disabled.
- Given the app is running, When the status view loads, Then it shows
  the steward service's health and version, the registered key count,
  the feature states, and the most recent audit events — metadata
  only, never a value.
- Given the entries view, When it loads, Then every registered key is
  listed with its class, its metadata (account / location / status
  where registered), and its presence — and no secret value, and no
  reveal control, exists anywhere in the app.
- Given the add form, When I submit a new key with a class and a
  value, Then the entry is added through Worf's existing management
  backend (vault write path, registry rebuild, service restart,
  presence proof) and the list shows it; the app's log records the
  key name and receipt only.
- Given an existing entry, When I replace its value, Then the change
  goes through the same backend and is verified by its length-only
  read-back. When I edit its class or its account / location / name
  metadata, Then the change lands through the backend's governed
  helpers and the list shows it.
- Given an entry, When I delete it, Then the app asks for an explicit
  confirmation first; on confirmation the removal goes through the
  backend (vault removal, registry rebuild, presence proof of
  absence). Without the confirmation, nothing is deleted.
- Given a TOTP entry, When I click its "Get code" control, Then the
  app asks the management backend for the current code and shows the
  code with its seconds-remaining in the app window only — the code
  is never written to the app log, the audit log, or any file, and no
  seed is ever displayed.
- Given the import panel, When I enter the path of an export file I
  produced and run the dry-run, Then the backend's counts-and-sites
  report is shown and the file is left in place; When I run the
  import, Then the backend's report is shown (imported / skipped
  counts; the plaintext file destroyed on full success, per
  US-DS-19). When I click "Export from Brave", Then the guided export
  is invoked through the backend and its progress state is shown —
  the app never drives Brave and never touches the Windows
  credential prompt.
- Given a feature toggle (export-import, register-at-use,
  fill-on-desktop), When I change it in the app, Then the state
  persists through the backend into Worf's feature state file and
  takes effect without a service restart, and the status view shows
  the new state.
- Given the posture view, When I run the check, Then the app runs
  Worf's host posture check (`worf-posture.ps1`, US-DS-24) and shows
  its overall verdict with one row per check (status + evidence) —
  findings only; the app changes nothing on the host.
- Given the Authorized AIs panel, When it loads, Then every AI client
  on Worf's allowlist is listed with its name, tier, status, issued
  date, and last-used time — display-safe fields only, no credential
  value ever — and approving or revoking a client goes through the
  backend, as in the web GUI.
- Given the app installer, When it runs, Then the app is built from
  the repo source with the in-box C# compiler, `WorfApp.exe` lands in
  `bin\` and its launcher beside it, the app source lands in
  `<Root>\app`, Desktop and Start Menu shortcuts for the app exist,
  and the install receipt reports the app as installed; Worf's
  Add/Remove Programs entry and the web GUI are unchanged. Given the
  app uninstaller, Then the app shortcuts and the app's program files
  are removed and the vault, Worf's state, and the service are
  untouched. Given either script pointed at a root that is not a Worf
  install (no `bin\worf-server.ps1`), Then it refuses before changing
  anything.
- Given the whole suite's run, When its outputs and the logs are
  inspected, Then no fake test value and no generated code appears in
  any of them (purity), every fake entry the tests created has been
  removed, and every toggle the tests touched is restored — the
  desktop is left exactly as the tests found it.
