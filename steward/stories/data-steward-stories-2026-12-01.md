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
