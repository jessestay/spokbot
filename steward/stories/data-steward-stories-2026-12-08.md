# Data Steward stories — Worf, Phase 3: credential intake

Jesse's direction (Dec 8, 2026): Worf gains two credential-intake paths, both
bounded by the same design rule that governs everything Worf does — **Worf
never extracts a credential from anywhere.** Values arrive only through an
act the owner performs himself:

1. **Register at the moment of use** (US-DS-20, shipped Dec 8, 2026 inside
   `wyze-capture.ps1`): when the owner personally enters a credential on the
   desktop, that one credential is registered with Worf in the same run, so
   Worf can fill it in the future and the login task never returns to the
   owner. Bulk collection from Brave Passwords or iCloud Passwords —
   including GUI automation around their per-item gates — was asked for and
   declined: a tool that empties password managers is a credential
   harvester, whatever it is named.
2. **Import from an official export** (US-DS-19): the owner personally runs
   a vault's own built-in export (Brave: Settings → Passwords → Export,
   gated by his in-person Windows authentication). Worf's feature starts
   from the export *file he produced*: import it into the encrypted vault,
   register the keys, verify every one, and destroy the plaintext file.

Design agreements for this phase:

- Values are stored only through the vault's own write path
  (`agent-vault/bin/set-secret.ps1`) and registered only through Worf's own
  intake (`worf-init-registry.ps1 -Force` rebuild from vault key names,
  service restart, `presence_check` proof) — the pattern proven by
  `wyze-capture.ps1`'s Register-WorfWyze step. No parallel store.
- **Never overwrite.** An import never replaces a value already in the
  vault; an existing key is skipped and reported.
- **No value is ever printed** — not in console output, not in logs, not in
  errors, not in the audit line. Reports carry counts and site names only.
- The plaintext export is destroyed (overwrite, then delete) only after a
  fully successful import. Any failure leaves the file in place and says so.
- Key naming for imported site logins follows the registry's existing
  convention (`WYZE_PASSWORD`, `WORDPRESS_ADMIN_PASSWORD`,
  `HOME_ASSISTANT_PASSWORD`): from the entry URL's host, take the site
  label (the registrable name, e.g. `github` from `www.github.com`),
  uppercase it, strip non-alphanumerics → `<LABEL>_PASSWORD`. When one
  export holds several usernames for the same site, the first takes the
  plain key and each later distinct username takes
  `<LABEL>_PASSWORD_<USERTOKEN>`, where USERTOKEN is the username's local
  part (before `@`), uppercased, with non-alphanumerics stripped (the same
  folding the site label uses).
  Derivation is deterministic, so re-importing the same file derives the
  same keys and every row lands on the skip path.

---

## Phase 3 — Credential intake

### US-DS-19 — Import from an official password export — 8 pts

As the data owner, I want Worf to import a password export file that I
personally produced with my browser's built-in export, so that the logins I
already keep become fillable by Worf without Worf ever reaching into the
browser or any other vault itself.

Acceptance criteria:

- Given a Brave/Chromium passwords CSV (header `name,url,username,password,note`),
  When I run the import in dry-run mode, Then it reports the number of
  importable entries and their site names only — no usernames in bulk, no
  password values, nothing written to the vault.
- Given an Apple Passwords CSV (header `Title,URL,Username,Password,Notes,OTPAuth`),
  When I run the import, Then the format is auto-detected from the header
  row and the entries import the same way; OTPAuth values are never stored
  (Worf holds passwords, not TOTP seeds — an entry with only an OTPAuth and
  no password is malformed for this feature).
- Given a file whose header matches neither supported format, When I run
  the import, Then it stops with a clear unknown-format error, imports
  nothing, and leaves the file in place.
- Given a valid export, When I run the import, Then each entry's value is
  stored through the vault's own write path under the conventional derived
  key, the registry is rebuilt once, the Worf service is restarted once,
  and every newly added key is proven with a `presence_check` before the
  import is called successful.
- Given an entry whose derived key already exists in the vault, When the
  import runs, Then that entry is skipped and counted as skipped — the
  existing value is never overwritten.
- Given an export containing the same row twice, When the import runs,
  Then the duplicate is imported once and skipped once.
- Given rows with commas or quotes inside fields, When the file is parsed,
  Then a real CSV parser reads them (no string splitting) and the values
  stored match the file exactly.
- Given an empty row or a row missing its URL, username, or password, When
  the import runs, Then that row is counted as malformed and skipped, and
  the remaining valid rows still import.
- Given a fully successful import, When it finishes, Then the source CSV
  is overwritten and deleted, the report says it was destroyed, and an
  audit line records the date, source format, imported count, skipped
  count, and file-destroyed flag — with no values and no usernames.
- Given any failure partway through an import, When it stops, Then the
  entries already imported stay imported, the source file is left in
  place, and the report states plainly how many were imported before the
  failure and what failed.

### US-DS-20 — Register a credential at the moment of use — 5 pts

As the data owner, I want a credential I personally enter on my desktop to
be registered with Worf in the same run, so that Worf can fill it in the
future and I am never asked for that login again. (Shipped Dec 8, 2026 as
the Register-WorfWyze step in `wyze-capture.ps1`; this story and its tests
are the backfilled coverage for that behavior.)

Acceptance criteria:

- Given I have just saved a credential into the vault through a capture
  tool, When the registration step runs, Then the registry is rebuilt from
  the vault's key names and the new key appears in the registry under the
  `logins` class.
- Given the registry has been rebuilt, When the Worf service restarts,
  Then a `presence_check` for the new key returns `present: true` — the
  registration is proven, not assumed.
- Given the registration step runs, When its output and logs are
  inspected, Then they contain the key name and its class only — never the
  value, its length in any receipt Worf returns, or any substring of it.
- Given registration fails partway (registry rebuild fails, or the service
  does not confirm), When the step ends, Then the credential itself stays
  saved in the vault, the failure is reported as a registration failure
  (not a save failure), and the Worf service is left running or restarted
  on a best-effort basis.
- Given a credential whose key is already registered, When the
  registration step runs again, Then it is idempotent: the key stays
  registered, the presence proof still passes, and no value is changed.
