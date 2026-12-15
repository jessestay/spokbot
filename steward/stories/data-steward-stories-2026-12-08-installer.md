# Data Steward stories — Worf, Phase 3 addendum: installer

Jesse's direction (Dec 8, 2026): "It should also have an install script
and add/remove program integration."

Until now Worf reached the desktop by hand: files copied into
`%USERPROFILE%\data-steward`, a scheduled task registered by a one-off
script, no record anywhere that the program exists. US-DS-29 packages
what the earlier stories built:

- **One installer, idempotent.** `Install-Worf.ps1` lays down the
  current program files from the repo source tree, seeds state only
  where a file is missing (an upgrade never overwrites the owner's
  policy, tokens, registry, or inventories), ensures the
  `Worf-DataSteward` scheduled task exists and the service answers
  health, creates a Start Menu shortcut for the management GUI
  (US-DS-21) when its entry point is present, and registers Worf in
  Windows Add/Remove Programs. Running it again is the upgrade path.
- **Add/Remove Programs is per-user.** The entry lives under HKCU, so
  installing and removing Worf never needs an administrator. It carries
  the version the live service itself reports on `/health`, the
  publisher "Stay N Alive", the install location, and uninstall
  strings that point at the deployed uninstaller.
- **Uninstall preserves the vault by default.** `Uninstall-Worf.ps1`
  removes the task, the shortcut, the program files, and the
  Add/Remove Programs entry — and stops there. The age-encrypted vault
  and Worf's state survive, so reinstalling is never a data loss.
  `-Purge` is the deliberate exception: it removes the vault and the
  state too, and the script prints plainly which mode ran.
- **The uninstaller cannot quietly take the live install.** Run
  against the live install root by a script, it refuses before
  touching anything unless the run carries an explicit `-ForceLive`
  — or arrives through the Add/Remove Programs entry itself
  (`-FromArp`, which only the registered UninstallString carries),
  because clicking Uninstall in Windows Settings is the owner's own
  deliberate act. Tests therefore can never remove the real Worf by
  accident: they run the full install → uninstall cycle against a
  throwaway root with its own task name, port, and Add/Remove
  Programs test entry, cleaned up afterwards.
- **The installer's `-RunGuidedExport` switch is the hook the GUI
  install checkbox passes** (US-DS-23): after a successful install it
  launches `worf-guided-export.ps1`, whose flow stops at the owner's
  Windows authentication prompt exactly as US-DS-23 specifies.

---

## Phase 3 — Credential intake (continued)

### US-DS-29 — Worf installs like a program: installer, Add/Remove Programs, safe uninstall — 5 pts

As the data owner, I want Worf delivered by a real installer that
registers it in Add/Remove Programs and an uninstaller that removes
the program without destroying my vault, so that Worf is ordinary
software on my machine — installable, upgradable, and removable — and
never a pile of hand-copied scripts my credential store depends on.

Acceptance criteria:

- Given the repo source tree, When the installer runs, Then the
  current program files land under the install root's `bin\` (with
  the stories and tests beside them), and the run ends with a
  metadata-only receipt naming the root, the version, and what was
  created.
- Given an existing install with owner state (policy, tokens,
  registry, inventories), When the installer runs again as an
  upgrade, Then program files are refreshed, existing state files
  are left byte-for-byte alone, and the service is restarted onto
  the new files and answers health.
- Given a completed install, When the `Worf-DataSteward` scheduled
  task is inspected, Then it exists, runs the installed
  `worf-server.ps1` at logon, and the service answers `GET /health`
  on its port.
- Given a completed install, When Add/Remove Programs is read, Then
  an entry exists with DisplayName "Worf", DisplayVersion equal to
  the version the service reports on `/health`, Publisher
  "Stay N Alive", the install location, UninstallString and
  QuietUninstallString pointing at the installed uninstaller, and
  NoModify / NoRepair set — registered per-user under HKCU, no
  administrator required.
- Given the GUI entry point (`worf-gui-open.ps1`, US-DS-21) is among
  the installed files, When the installer runs, Then a Start Menu
  shortcut for the GUI exists; given the entry point is absent, the
  shortcut step is skipped and the receipt says so.
- Given a successful install, When it was invoked with
  `-RunGuidedExport`, Then `worf-guided-export.ps1` is launched at
  the end of the install (the switch the GUI install checkbox
  passes); without the switch, it is not launched.
- Given an installed Worf, When the uninstaller runs in its default
  mode, Then the scheduled task, the Start Menu shortcut, the
  program files, and the Add/Remove Programs entry are removed, the
  vault and the state are preserved, and the output states plainly
  that the preserve-data mode ran.
- Given an installed Worf, When the uninstaller runs with `-Purge`,
  Then the vault and the state are removed along with everything
  the default mode removes, and the output states plainly that the
  purge mode ran.
- Given the uninstaller pointed at the live install root, When it
  runs without `-ForceLive` and not through the Add/Remove Programs
  entry point (`-FromArp`), Then it refuses before changing
  anything: the live task, entry, and service are untouched.
- Given the automated test suite, Then it proves the full cycle —
  install, Add/Remove Programs read-back, idempotent re-install,
  preserve uninstall, purge uninstall, live-root refusal — against
  a throwaway root with its own task name, port, and test entry,
  and cleans the throwaway root up completely. The suite never runs
  the uninstaller against the live install.
