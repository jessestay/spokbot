# Data Steward stories — Worf, Phase 3 addendum: guided export

Jesse's direction (Dec 8, 2026): "Can you have Worf be capable of running
the Brave and/or Apple passwords export itself? The easier you can make
this for the end user, the better."

US-DS-19's import starts from an export file the owner produced by
clicking through Brave himself. US-DS-23 removes every click around the
one step that must stay his:

- **Worf runs the export flow; the owner only authenticates.** Worf opens
  Brave at the Password Manager settings page, brings it to the front,
  and clicks **Export passwords → Download file** for him. The Windows
  authentication prompt that click triggers is the export's own
  protection, and it is a hard stop: Worf never types, stores, requests,
  or bypasses the owner's Windows password or PIN, and never automates
  past that prompt. There is no code path in this feature that touches
  the OS credential.
- After the owner authenticates (and clicks Save if Brave shows a save
  dialog), Worf watches the folder the file lands in, recognises the
  export by the import feature's own header detection, and hands it
  straight to the US-DS-19 import: dry-run summary first, then the real
  import, which destroys the plaintext file on success.
- **Apple Passwords has no export on Windows** (established fact), so
  there is no Apple guided export. Apple-sourced logins reach Worf by
  register-at-use (US-DS-20) or by an export file the owner produces on
  an Apple device and brings over (US-DS-19 already accepts the format).
- The whole run is non-interactive and machine-readable: every state
  transition is one JSON line on stdout (`started`,
  `waiting_for_authentication`, `watching`, `file_detected`, `dry_run`,
  and a final receipt), so the Worf GUI and the GUI installer can invoke
  it directly. The entry point is `worf-guided-export.ps1` with no
  required arguments.
- Test boundary (stated, not implied): automated tests prove the launch
  reaches the export page with the Download file button present (CDP
  check) and prove the watch + hand-off end to end with fixture files.
  Tests never click Download file and never produce a real export — a
  real export of the owner's passwords is not test data.

Reality check performed during the build (Brave 1.100.62, desktop
DESKTOP-4U63DES): a CDP-opened tab at `chrome://password-manager/settings`
shows `cr-button#exportPasswordsButton` ("Download file"); the same
button is reachable by clicking settings → Autofill and passwords →
Password Manager → Settings. Element clicks through shadow DOM were
exercised on every step except the final Download file click, which is
the step that raises the owner's authentication prompt.

---

## Phase 3 — Credential intake (continued)

### US-DS-23 — Worf runs the Brave export; the owner only authenticates — 8 pts

As the data owner, I want Worf to drive Brave's own password export up
to the Windows authentication prompt and take over again the moment the
export file lands, so that importing my logins costs me one password
entry and no hunting through settings — while the authentication itself
remains mine, in person, every time.

Acceptance criteria:

- Given Brave is running with its debugging port (the desktop's normal
  state) or not running at all, When the guided export starts, Then
  Brave shows the Password Manager settings page with the "Export
  passwords / Download file" button present, brought to the foreground.
- Given the export page is ready, When the guided export triggers the
  Download file action, Then it reports the `waiting_for_authentication`
  state and the only remaining manual steps are the owner's: entering
  his Windows password or PIN at the operating system's prompt (and
  clicking Save if a save dialog follows). The tool never types, stores,
  requests, or bypasses that credential, and contains no code path that
  reads it.
- Given the tool is watching, When a new CSV appears in Brave's download
  folder whose header matches the import feature's own format detection,
  Then the tool announces it, runs the US-DS-19 import in dry-run mode
  and reports its counts, then runs the real import, and the plaintext
  file is destroyed by the import on success.
- Given a new CSV appears whose header matches no supported export
  format, When the tool checks it, Then the file is left exactly as it
  was, the mismatch is reported, and the tool keeps watching.
- Given no export file appears before the timeout (default 10 minutes),
  When the watch ends, Then the tool reports that no export was
  completed, imports nothing, and writes its audit line — a cancelled
  authentication prompt is a quiet timeout, never an error storm.
- Given any completed run, Then exactly one metadata-only audit line
  records whether a file was detected, the import counts, and whether
  the file was destroyed — no values, no usernames.
- Given the GUI installer invokes the tool non-interactively with no
  arguments, Then it runs the full flow start to finish, reporting every
  state transition as a JSON line on stdout, including
  `waiting_for_authentication` while it waits for the owner.
- Given the automated test suite, Then it proves the launch reaches the
  export page (button present, checked over CDP) and proves the watch
  and hand-off with fixture CSVs — and it never clicks Download file
  and never produces a real export.
