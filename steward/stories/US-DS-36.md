# US-DS-36 — Revocable scoped tokens preferred over passwords

**Story:** As the data owner, I want a service that offers a revocable, scoped token to be registered and used by its token rather than its account password, so that the credential in play can be revoked and scoped without touching the account itself.

**Difficulty:** 3 points.

**Context:** Part of the credential-delegation design (Dec 15, 2026). The account password's only remaining job is the owner's own sign-in at the service itself; Worf does not hold it for use.

## Acceptance criteria

1. Given a service that offers revocable scoped tokens, When its credential is registered, Then the registry home kind for the key is `token` and the location descriptor names the token and its scope.
2. Given a registered key whose home kind is `token`, When a `browser_signin` request names it, Then Worf returns `blocked` with reason `wrong_home`.
3. Given a token-homed key whose token the service reports revoked, When the rejection is reported to Worf, Then the registry entry is flagged and Worf does not fall back to the account password, which it does not hold for use.

## Tests

- `tests/us-ds-36-token-preference.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-36.md` in the Spokbot framework repository.
- Vikunja: task 2803 (project 2), "US-DS-36 — Revocable scoped tokens preferred over passwords" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2804 (project 45), "US-DS-36 — Revocable scoped tokens preferred over passwords" — created and verified by read-back Dec 15, 2026.
