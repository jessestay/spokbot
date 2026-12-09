# Data Steward Stories — 2026-12-08 (log hygiene)

## US-DS-28 — Log hygiene: no personal information in logs (5 points)

As Jesse (the owner), I want no value from my vault — including identity
strings like my usernames and email addresses, not just passwords — to
appear in any log file, so that troubleshooting and build work never
exposes my personal information in a record that can be copied, synced,
or shown to anyone else.

Context (Dec 8, 2026, Jesse's order, 22:57 MST): "none of my personal
info should ever be public." Trigger: the US-DS-22 regression run
reported US-DS-03 audit purity failing with leaks=2 — the vault values
for HOME_ASSISTANT_USER and WYZE_EMAIL. Root-cause work the same night
established three separate facts:

1. Worf's own audit log and server log contained NO vault values at all
   (verified by a direct scan mirroring the test). The two values reached
   the test's haystack through its own captured receipts: the suite calls
   list_inventory with the owner token, and the owner read-back returns
   registered entries (US-DS-18) whose account identifiers are, by
   design, the owner's account names — two of which coincide with vault
   values because the same email/username is reused across services.
2. A Dec 2 build record stored under logs/ quoted live registration
   read-backs verbatim, including those account identifiers.
3. Troubleshooting shell work left the same email/username in the WSL
   shell history and in an n8n log on the desktop.

Acceptance criteria:

- Given any log file on the desktop (Worf logs, build/run records in the
  logs folder, shell histories, troubleshooting outputs), when it is
  scanned for every current vault value, then zero values are present;
  values found are redacted in place to [KEY_NAME] form.
- Given Worf's audit log and server log, when US-DS-03 runs, then both
  logs are scanned strictly for every vault value, with no exclusion
  beyond the pre-existing key-name collision rule.
- Given owner receipts that return registered inventory entries by
  design, when US-DS-03 scans the run's receipts, then a vault value
  identical to — or contained in — a registered entry's account
  identifier is counted as a registered-account exclusion (reported in
  the test detail), never silently ignored; this mirrors the US-DS-17
  rule that owner receipts may carry registered metadata while logs may
  not.
- Given any other vault value (a password, a token, a key that is not a
  registered account identifier), when it appears in a receipt, then
  US-DS-03 still fails — proven by the US-DS-28 narrowness regression,
  which runs a non-account vault value through the receipts scan in
  memory and requires it to be caught.
- Given functional stores and configs (the encrypted vault, the
  encrypted inventory stores, stack.env, git config and credential
  stores), when the cleanup runs, then they are NOT altered: the rule
  governs logs and output, not the data the machine needs to function.

Notes:

- Story number chosen above the range used by the other Dec 8 builds
  (highest in flight when this was written: US-DS-24); renumber on
  collision when the night's builds merge.
- The fix is a test-semantics correction plus a one-time scrub. No Worf
  server behavior changes: registered account metadata remains owner-only
  read-back, exactly as US-DS-18 designed it.
