# US-DS-38 — Retirement of Worf's custom password store

**Story:** As the data owner, I want every key in Worf's own age-encrypted password store migrated to its proper home under the delegation design and then removed — browser logins to the browser's own store, non-browser secrets to the OS vault, token services to a token — with the value-writing path removed alongside the store, so that Worf ends as a names-only registry and conductor, holding nothing.

**Difficulty:** 8 points.

**Context:** The closing story of the credential-delegation design (Dec 15, 2026). It reconciles US-DS-32: auto-delete governs only what Worf's own store still holds; a credential held anywhere else is flagged in the registry, and its removal is the owner's act or the owner store's own route — Worf never reaches into a browser store, an OS vault, or a service to delete. It supersedes US-DS-07 (whose story now carries the supersession note) and re-scopes US-DS-19/US-DS-20/US-DS-23: as intake into Worf's store they retire with it, and their surviving substance is the metadata-only registration act US-DS-18/US-DS-37 govern. US-DS-05 (fill_on_desktop) is re-scoped to owner-directed desktop entry of OS-vault-held values; browser logins are autofill's. US-DS-22 (TOTP seeds) is an open class decision for the owner — an OS vault cannot generate codes — and no full-store wipe proceeds until it is decided; nothing in this story moves seeds.

## Acceptance criteria

1. Given a Worf-store key registered with home kind `os-vault`, When the retirement tool runs for that key on the owner's machine, Then the value is written to the OS vault under the key's name, OS-vault presence for the name is verified before anything is removed, the key is removed from Worf's store, and the receipts name the key and the outcome only.
2. Given a Worf-store key with no registry entry or no home kind, When the retirement tool runs for it, Then it refuses with reason `no_registered_home` and the key stays untouched.
3. Given a Worf-store key registered with home kind `browser`, When the retirement tool runs for it, Then it refuses with reason `interactive_step_required` and the key stays until the browser holds the login and the owner confirms.
4. Given a registered credential whose home is external to Worf's store, When an owner-tier caller reports a definitive rejection (`wrong_password` or `credentials_mismatch`) for it, Then the registry entry is flagged with the rejection class and time, the receipt reports `flagged`, and Worf issues no deletion into the owner store.
5. Given a key still held in Worf's own store during the retirement window, When an owner-tier caller reports a definitive rejection for it, Then US-DS-32 applies as built: the key is deleted and the deletion is audit-logged.
6. Given any registered credential, When a rejection report carries an ambiguous class (network error, timeout, CAPTCHA, lockout, rate limit, page change, second-factor failure), Then the credential is kept, no flag is set, and the ambiguity is audit-logged.
7. Given the retirement tooling ships, When the steward source tree is inspected, Then it contains no set-secret write path into a Worf-owned store, and US-DS-07's story carries its supersession note — no shipped component writes credential values into a Worf-owned store or reads a browser's credential database.

## Tests

- `tests/us-ds-38-store-retirement.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-38.md` in the Spokbot framework repository.
- Vikunja: task 2807 (project 2), "US-DS-38 — Retirement of Worf's custom password store" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2808 (project 45), "US-DS-38 — Retirement of Worf's custom password store" — created and verified by read-back Dec 15, 2026.
