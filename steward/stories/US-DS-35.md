# US-DS-35 — Non-browser secrets in the OS credential vault

**Story:** As the data owner, I want secrets no browser can hold — a Wi-Fi password, a device credential — to live in my operating system's credential vault (Windows Credential Manager, macOS Keychain, or Linux Secret Service) behind one Worf abstraction, so that desktop tooling fetches them by name at the moment of use and Worf keeps no store or file format of its own for them.

**Difficulty:** 8 points.

**Context:** Part of the credential-delegation design (Dec 15, 2026). The abstraction is the point: the steward names the vault by role, never by product, and a platform without an implemented route fails closed rather than falling back to a Worf-owned store.

## Acceptance criteria

1. Given a registered key whose home kind is `os-vault`, When an `os_vault_presence` request names the key, Then Worf reports `present: true` or `present: false` and the value appears in no receipt, log, or file.
2. Given the steward runs on a platform whose OS-vault route is not implemented, When an `os_vault_presence` request names a key, Then Worf returns `blocked` with reason `os_vault_unsupported` and attempts no fallback to a Worf-owned store.
3. Given desktop tooling on the owner's machine needs a non-browser secret, When it calls the OS-vault library by name in process, Then it receives the value in process only, and the Worf request API offers no action that returns a value to any caller.

## Tests

- `tests/us-ds-35-os-vault.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-35.md` in the Spokbot framework repository.
- Vikunja: task 2801 (project 2), "US-DS-35 — Non-browser secrets in the OS credential vault" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2802 (project 45), "US-DS-35 — Non-browser secrets in the OS credential vault" — created and verified by read-back Dec 15, 2026.
