# Data Steward stories — "Worf", the Spokbot security & privacy role

Jesse's direction (Dec 1, 2026): build a local desktop agent — named **Worf**,
after Star Trek's security chief — that never shares data with the Internet,
stores private data fully encrypted locally, fills banking/private data on the
desktop for the crew, and becomes a Spokbot role: all secure/privacy tasks route
to Worf (form fills, private-data entry, governing-law checks on where private
data can and can't be used when the requester is not the data owner), so crew
leadership stops asking the owner to fill these out.

Design agreements (Dec 1, 2026):
- Worf builds on the existing desktop age-encrypted agent-vault; it reads
  secrets through the same get-secret pattern and never reinvents the vault.
- Core rule: Worf **never transmits values off the desktop**. It acts only on
  the desktop and returns receipts (`done` / `blocked` / `needs-you`) plus a
  metadata-only audit log.
- Worf changes who **types**, not who **authorizes**. The owner's authorization
  policy is stored as policy Worf enforces; refusals are the feature.
- Development follows the Nov 20 hard rule: BDD/TDD — tests are authored from
  these acceptance criteria before implementation code, and no step proceeds
  past red tests.
- Code home: the `steward/` component inside github.com/jessestay/spokbot.
  Only code, docs, stories, and tests with synthetic fixtures live in the repo.
  Live deployment data (real vault key names in the registry, the owner's
  policy instance, audit-log contents, desktop paths/usernames) never leaves
  the desktop.

Data classes used across the stories: `logins`, `banking`, `tax-ids`,
`general`. Owner-only classes at Phase 1: `banking`, `tax-ids`.

---

## Phase 1 — Steward service on the desktop

### US-DS-01 — Encrypted-store access (presence without exposure) — 5 pts

As a crew agent, I want to ask Worf whether a named private item exists in the
owner's encrypted store, so that I can plan work without ever seeing the value.

Acceptance criteria:
- Given a key name registered in the data-class registry, When I call
  `presence_check` with a valid crew token, Then Worf returns `present: true`
  or `present: false` and nothing else about the value.
- Given any presence_check response, When it is inspected, Then it contains no
  substring of the stored value, no value length, and no value hash.
- Given a key name that is not in the registry, When I call `presence_check`,
  Then Worf returns `blocked` with reason `unregistered_key` (Worf never probes
  the store for unregistered names).
- Given the underlying vault is unreadable, When any store action is attempted,
  Then Worf returns `blocked` with reason `vault_unavailable` and writes an
  audit entry.

### US-DS-02 — Policy skeleton: owner-only data classes — 5 pts

As the data owner, I want my banking and tax-id data classes to act only on
requests I have authenticated, so that crew convenience never becomes crew
access to my most sensitive data.

Acceptance criteria:
- Given a request carrying the owner token, When it targets a key in an
  owner-only class (`banking`, `tax-ids`), Then the policy check allows it.
- Given a request carrying only the crew token, When it targets a key in an
  owner-only class, Then Worf returns `blocked` with reason
  `owner_only_class` — for every action type, including `presence_check`.
- Given a request with a missing or invalid token, When it targets any class,
  Then Worf returns `blocked` with reason `unauthenticated`.
- Given a request naming a data class that does not exist, When the policy
  check runs, Then it fails closed: `blocked` with reason `unknown_class`.
- Given any policy decision, When it is made, Then the decision and its reason
  are written to the audit log as metadata.

### US-DS-03 — Metadata-only audit log with a purity guarantee — 3 pts

As the data owner, I want every Worf request and decision recorded in an
append-only audit log that provably contains no secret values, so that I can
audit the auditor.

Acceptance criteria:
- Given any completed or blocked request, When the audit log is read, Then it
  holds an entry with timestamp, requester role, data class, action, decision,
  and result — and no other payload fields.
- Given the full set of values in the encrypted store, When the audit log is
  scanned for any of those values, Then zero values are found (automated
  purity test, run on the desktop, reporting counts only).
- Given the audit log file, When a request completes, Then entries are only
  ever appended; no code path rewrites or truncates the log.

### US-DS-04 — Local request API, health, and receipts — 3 pts

As a crew agent, I want a small local API on the desktop — reachable only from
the desktop itself and the owner's private tailnet — so that I can send Worf
requests and get back receipts, never values.

Acceptance criteria:
- Given the Worf service is running, When a health request arrives from
  localhost or the tailnet address, Then it returns service status and version
  metadata only.
- Given a request arrives from any interface other than localhost/tailnet,
  Then the service does not answer (it is not bound there).
- Given any request, When Worf finishes, Then the response is a receipt:
  `done`, `blocked`, or `needs-you`, with a machine-readable reason — never a
  secret value.
- Given the service restarts, When it comes back up, Then it loads its tokens
  from its own age-encrypted token file and never writes them to disk in
  plaintext.

### US-DS-05 — fill_on_desktop primitive — 5 pts

As a crew agent, I want Worf to place a stored value into a form on the
desktop itself, so that private data reaches the form without ever travelling
to me or through any network service.

Acceptance criteria:
- Given an allowed policy decision for a `fill_on_desktop` request, When Worf
  acts, Then the value is retrieved inside the desktop session and entered
  into the named target on the desktop; the response receipt carries only the
  target name and a success flag.
- Given a `fill_on_desktop` request with target `dry-run`, When Worf acts,
  Then it performs the full policy check and retrieval path and returns a
  receipt confirming retrieval succeeded — the value itself appears nowhere in
  the response, the audit log, or any file.
- Given a blocked policy decision, When `fill_on_desktop` is requested, Then
  the value is never retrieved from the store (policy runs before retrieval).
- Given the target window or form is not available on the desktop, When Worf
  attempts the fill, Then it returns `needs-you` with reason
  `target_unavailable` and the value is discarded from memory.

### US-DS-06 — Data-class registry — 2 pts

As the data owner, I want a registry that records which store keys belong to
which data class — key names only — so that policy has something deterministic
to decide on.

Acceptance criteria:
- Given the registry file, When it is read, Then it maps key names to data
  classes and contains no values, no value fragments, and no hints.
- Given a key with no registry entry, When any action targets it, Then Worf
  fails closed (`blocked`, reason `unregistered_key`).
- Given a class is marked owner-only in the policy file, When the registry is
  edited, Then no edit can demote an owner-only class without an owner-token
  request (Phase 1: registry edits are local-file operations on the desktop,
  performed by the owner or by Worf under an owner request only).

---

## Phase 2 — Credential sync into the vault

### US-DS-07 — Brave password-store watcher — 8 pts

> **SUPERSEDED (Dec 15, 2026)** by US-DS-33/US-DS-38 (see
> `data-steward-stories-2026-12-15-credential-delegation.md`). This
> story's mechanism — decrypting a browser's password store into
> Worf's vault — is exactly what the credential-delegation design
> forbids: no Worf component reads a browser's credential database.
> The story below stays as the historical record of what was built.

As the data owner, I want Worf to notice when I save or update a login in my
desktop Brave profile and sync it into the encrypted vault, so that the crew's
picture of my logins stays current without me exporting anything by hand.

Acceptance criteria:
- Given a login is saved or changed in the desktop Brave password store, When
  the watcher runs, Then the new/updated credential is decrypted locally
  (same-user DPAPI, on the desktop only) and written into the age-encrypted
  vault under a registered `logins` key name.
- Given a credential sync completes, When the audit log is read, Then it shows
  the key name, origin site, and decision metadata — never the password.
- Given a stored Brave credential cannot be decrypted, When the watcher runs,
  Then it logs `needs-you` for that entry and continues with the rest.
- Given the watcher is running, When network interfaces are inspected, Then
  the watcher makes no outbound connections of any kind.

### US-DS-08 — iCloud Passwords, export-assisted import — 5 pts

As the data owner, I want a guided, export-assisted path for iCloud Passwords
(which exposes no API), so that those logins can join the vault without
pretending an integration exists.

Acceptance criteria:
- Given the owner produces a standard iCloud Passwords CSV export on the
  desktop, When Worf's import runs, Then each row is mapped to a registered
  `logins` key name and written into the vault, and the CSV is securely
  deleted afterwards.
- Given the import finishes, When the audit log is read, Then it records the
  count and key names imported — never values.
- Given a row whose site matches no registry naming rule, When the import
  runs, Then the row is reported as `needs-you` (owner names it) rather than
  guessed.

---

## Phase 3 — Policy engine

### US-DS-09 — Deterministic policy engine with governing-law checks — 8 pts

As the data owner, I want every Worf action decided by deterministic rules
over data class × purpose × whether the requester is the data owner, so that
"can this data be used here?" is answered by policy, not by an agent's mood —
including when the requester is asking about someone else's data.

Acceptance criteria:
- Given a request stating a data class, a purpose, and a requester identity,
  When the policy engine evaluates it, Then the same inputs always produce the
  same decision, and the decision cites the rule that fired.
- Given a requester who is not the data owner, When the requested data belongs
  to a different owner, Then the engine returns `blocked` unless the owning
  party's stored policy explicitly grants that class × purpose combination.
- Given a purpose that implies transmitting data off the desktop (email it,
  paste it into a web service, read it aloud to a third party), When the
  engine evaluates it, Then it returns `blocked` for all private classes —
  transmission is not a purpose Worf can fulfill.
- Given a rule conflict, When the engine evaluates, Then the more restrictive
  rule wins (fail closed) and the conflict is written to the audit log.

### US-DS-10 — Local LLM advisor (advises, never decides) — 5 pts

As a crew agent, I want Worf's local model to help match a messy form to the
right stored fields, so that fills are faster — while the deterministic policy
engine keeps every actual decision.

Acceptance criteria:
- Given a form whose fields don't exactly match registry key names, When the
  advisor runs, Then it proposes field→key mappings with confidence scores,
  and the deterministic policy engine still makes the allow/block decision.
- Given the advisor is confident about a mapping, When the fill proceeds, Then
  it proceeds only because policy allowed it — advisor confidence is never an
  input to the policy decision.
- Given the advisor runs, When its inputs and outputs are inspected, Then it
  has seen field names and key names only — never a stored value.
- Given no local model is available, When a request arrives, Then Worf still
  serves exact-match requests (the advisor is an enhancement, not a
  dependency).

---

## Phase 4 — Spokbot packaging

### US-DS-11 — Worf as a named Spokbot role — 8 pts

As a Spokbot operator, I want Worf to ship as a named role in the per-role
model system, running a shipped-default LOCAL model only, so that every install
gets the same security posture and no private-data task is ever routed to a
cloud model.

Acceptance criteria:
- Given a default Spokbot install, When the role roster is listed, Then Worf
  appears with its capability set (presence_check, fill_on_desktop,
  policy_check) and its model assignment is a local model.
- Given any configuration surface, When an operator tries to assign a cloud
  model to the Worf role, Then the assignment is rejected with the reason
  recorded (Worf's model class is local-only by policy, not preference).
- Given a Worf task completes, When its output is inspected, Then it contains
  receipts and metadata only — the role's output contract forbids values.

### US-DS-12 — Crew routing: secure/privacy tasks go to Worf — 5 pts

As a crew lead, I want requests that involve private data to route to Worf
automatically, so that leadership stops asking the owner to fill out forms and
stops handling values it should never hold.

Acceptance criteria:
- Given a crew task that requires entering banking, tax-id, or login data into
  a form, When the router classifies it, Then it is dispatched to Worf with
  the target and key names — and the requesting agent never receives the
  values.
- Given Worf returns `blocked`, When the crew lead reports status, Then the
  report carries Worf's reason verbatim and no workaround is attempted by any
  other role.
- Given Worf returns `needs-you`, When the owner is notified, Then the notice
  names the exact decision only the owner can make (an authorization change, a
  target to open) — never a request to "just send the password."

---

## Phase 2 slice — The bank vault (named-institution inventory)

Jesse's direction (Dec 1, 2026): build the bank vault in the approved shape —
**named institutions only, owner-only banking class, the owner verifies each
entry**. No bank logins, no drive scraping for numbers: the inventory holds
institution names, account labels, account types, and masked identifiers
(last-4 only, and only where the owner's own records already state them).
Where a record states no last-4, the entry says so — the owner's verification
step on the desktop is what supplies it.

Doctrine (Jesse's clarification, Dec 1, 2026 — see the data-steward skill):
vaulting is not limited to the owner's own data. Lawful bases: (a) the data
subject is the owner; (b) the data subject is the owner's **dependent**;
(c) the data subject has **delegated or consented** (including consent via a
privacy-policy agreement). Every inventory entry records its basis, and the
governing law is the **data subject's local law** (recorded as the entry's
jurisdiction).

### US-DS-13 — Banking inventory model in its own encrypted store — 5 pts

As the data owner, I want my financial institutions recorded as a structured
inventory in a store that is separate from the login vault and encrypted at
rest the same way, so that Worf knows what accounts exist without holding a
single full account number.

Acceptance criteria:
- Given the inventory store, When it is inspected on disk, Then it is a single
  age-encrypted file under Worf's state directory — separate from the login
  vault and from Worf's token file — and no plaintext copy of it exists
  anywhere on the desktop after setup.
- Given an inventory entry, When it is read through Worf, Then it carries:
  entry id, institution name, account label, account type, masked identifier
  (last-4 or "not yet captured"), basis, jurisdiction, and verification
  status.
- Given any entry, When its masked identifier is inspected, Then it is either
  absent (identifier not yet captured) or exactly 4 digits — a full account
  number can never be represented in the inventory.
- Given the inventory is populated, When the source records are re-checked,
  Then every institution in it is one the owner's own financial records name —
  named institutions only, nothing discovered by scanning.

### US-DS-14 — Every entry records its vaulting basis and jurisdiction — 3 pts

As the data owner, I want each inventory entry to record why Worf may hold it
and which jurisdiction's law governs it, so that holding a dependent's or a
consenting person's data is a recorded legal basis, not an assumption.

Acceptance criteria:
- Given any inventory entry, When it is listed, Then its `basis` is one of
  `owner`, `dependent`, or `delegated-consent`, and the data subject is named
  in the entry.
- Given an entry whose basis is `delegated-consent`, When it is listed, Then
  the consent source is named in the entry.
- Given any inventory entry, When it is listed, Then its `jurisdiction` names
  the data subject's local jurisdiction (the standing rule: the governing law
  is the data subject's local law).
- Given an entry with a missing or empty basis or jurisdiction, When the
  inventory is written, Then the write is refused (fail closed) — an entry
  without a recorded basis is never stored.

### US-DS-15 — Inventory access is owner-only, including listing — 3 pts

As the data owner, I want the banking inventory reachable only on
owner-authenticated requests, so that even the *shape* of my finances (which
institutions, how many accounts) is information the crew cannot enumerate.

Acceptance criteria:
- Given a request carrying only the crew token, When it calls
  `list_inventory`, Then Worf returns `blocked` with reason
  `owner_only_class` — listing is an owner-only action, not a metadata peek.
- Given a request carrying the owner token, When it calls `list_inventory`,
  Then Worf returns `done` with the inventory entries (metadata and masked
  identifiers only).
- Given a request with a missing or invalid token, When it calls any
  inventory action, Then Worf returns `blocked` with reason
  `unauthenticated`.
- Given a blocked inventory request, When the audit log is read, Then the
  entry records the decision with `retrieved: false` — the inventory store
  was never opened for a blocked request (policy before retrieval).

### US-DS-16 — Owner verification workflow — 5 pts

As the data owner, I want to verify each inventory entry myself — confirming
it is real and mine, and supplying a masked identifier where my records
didn't state one — so that the inventory becomes trusted data one deliberate
confirmation at a time.

Acceptance criteria:
- Given the inventory is populated from records, When it is first listed,
  Then every entry's status is `UNVERIFIED`.
- Given an entry id and an owner-authenticated request, When
  `verify_inventory_entry` runs, Then the entry's status becomes `VERIFIED`
  and the verification time is recorded in the entry.
- Given an entry whose identifier was not yet captured, When the owner
  verifies it and supplies a last-4, Then the entry records that last-4; a
  supplied identifier that is not exactly 4 digits is refused with
  `blocked / invalid_masked_id` and the entry is unchanged.
- Given an entry that already has a masked identifier, When a verify request
  supplies a *different* last-4, Then Worf returns `blocked` with reason
  `identifier_mismatch` and the entry is unchanged — verification confirms,
  it never silently overwrites.
- Given a crew-token request, When it calls `verify_inventory_entry`, Then
  Worf returns `blocked` with reason `owner_only_class`.
- Given a verify request naming an entry id that does not exist, When it
  runs, Then Worf returns `blocked` with reason `entry_not_found`.

### US-DS-17 — Audit purity extends to the inventory store — 2 pts

As the data owner, I want the audit-purity guarantee re-proven with the
banking inventory in place, so that adding a second store cannot quietly
weaken the guarantee the first store shipped with.

Acceptance criteria:
- Given the inventory store is populated, When the purity scan runs, Then no
  entry's masked identifier appears as a standalone token in the audit log or
  the server log (receipts to the owner may carry masked identifiers; the
  logs may not).
- Given the full vault value set, When the purity scan runs after inventory
  actions have been exercised, Then zero vault values appear in the audit
  log, the server log, or any captured receipt (the Phase 1 guarantee,
  re-run with the new store live).
- Given any inventory action (allowed or blocked), When the audit log is
  read, Then its entries carry the same metadata field set as every other
  Worf action — no new payload fields appear.

---

## Phase 2 slice — Metadata-only registration path

Jesse's direction (Dec 2, 2026): whenever a NEW account, credential, or
private datum is created, it is loaded into Worf as part of the same job.
Some credentials live outside the desktop vault by design — e.g. logins held
only in Muse's Secure Vault — so Worf needs an intake that records *that an
item exists and where its value lives*, without ever taking the value.
Registration is metadata-only: the entry stores the location of the value,
never the value.

### US-DS-18 — Metadata-only registration of externally-held items — 5 pts

As a crew agent (or the owner), I want to register a newly created account
or credential with Worf as a metadata-only entry — key name, data class, and
a descriptor of where the value lives — so that Worf's picture of what
exists stays current even when the value itself is held elsewhere and must
never pass through Worf.

Acceptance criteria:
- Given an authenticated request (owner or crew) naming a key, a class that
  exists in Worf's policy, a location descriptor (where the value lives,
  e.g. "Muse Secure Vault (make.com)"), a vaulting basis with its subject,
  and a jurisdiction, When `register_inventory_entry` runs, Then Worf stores
  a metadata entry with status `UNVERIFIED` (verified is always false at
  registration, whatever the request claims) and returns `done`.
- Given a registration payload carrying any value-like field (a password,
  secret, token, credential value, full account number, or any field outside
  the metadata allowlist), When it is submitted, Then Worf returns `blocked`
  — `value_field_rejected` for a value-like field, `unexpected_field` for
  any other non-metadata field — and stores nothing. A rejected value
  appears in no receipt, no log, and no store.
- Given a registration naming a class that does not exist, When it runs,
  Then Worf returns `blocked` with reason `unknown_class` (fail closed).
- Given a crew-token request, When it registers an entry into an owner-only
  class (`banking`, `tax-ids`), Then Worf returns `blocked` with reason
  `owner_only_class`; the owner token may register into any class.
- Given a key that is already registered (in the vault-key registry or the
  metadata store), When registration is attempted again, Then Worf returns
  `blocked` with reason `already_registered` — registration never silently
  overwrites an existing entry.
- Given a registered entry, When the owner calls `list_inventory`, Then the
  entry is read back among the registered entries with its key, class,
  account identifier (metadata), location descriptor, basis, jurisdiction,
  and status; and When any authenticated requester calls `list_classes`,
  Then the key appears under its class.
- Given a registered key whose value lives elsewhere, When `presence_check`
  runs for it, Then Worf returns `present: true` — presence is about the
  item existing under Worf's governance, not about the value sitting in the
  desktop vault.
- Given a registered entry, When the owner calls `verify_inventory_entry`
  for it, Then it verifies exactly like a banking entry (status becomes
  `VERIFIED`, verification time recorded); a crew request is `blocked /
  owner_only_class`; an unknown id is `blocked / entry_not_found`; and
  because a registered entry carries no identifier, supplying a `masked_id`
  for one is refused with `blocked / invalid_masked_id` and the entry is
  unchanged.
- Given the metadata store, When it is inspected on disk, Then it is a
  single age-encrypted file in Worf's state directory, beside the banking
  inventory and written with the same encrypted-store pattern — and no
  plaintext copy of it exists.
- Given any registration or verification of a registered entry, When the
  audit log is read, Then the entry carries the same metadata field set as
  every other Worf action, and no submitted payload value appears in the
  audit log, the server log, or any receipt.
