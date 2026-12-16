# US-DS-34 — Delegated sign-in stop behavior

**Story:** As the data owner, I want a delegated sign-in that cannot complete through the browser's own autofill to stop and tell me why, so that a missing or stuck login never turns into an agent improvising with a password of its own.

**Difficulty:** 5 points.

**Context:** The stop half of the credential-delegation design (Dec 15, 2026). US-DS-33 covers the sign-in that works; this story covers every way it cannot — and the rule that in each case the flow stops for the owner rather than working around the stop with a stored copy.

## Acceptance criteria

1. Given a registered browser-homed key, When the browser reports it holds no saved login for the page, Then Worf returns `needs-you` with reason `no_saved_login` and attempts no fill from any store of its own.
2. Given a delegated sign-in in progress, When the browser reports its password vault is locked, Then Worf returns `needs-you` with reason `autofill_locked` and the flow stops for the owner.
3. Given a delegated sign-in in progress, When the browser still shows the login form after the autofill window, Then Worf returns `needs-you` with reason `autofill_stalled` and the flow stops for the owner.
4. Given a registered key carrying an uncleared rejection flag, When a `browser_signin` request names it, Then Worf returns `blocked` with reason `credential_flagged` and directs no navigation.

## Tests

- `tests/us-ds-34-signin-stop-behavior.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-34.md` in the Spokbot framework repository.
- Vikunja: task 2799 (project 2), "US-DS-34 — Delegated sign-in stop behavior" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2800 (project 45), "US-DS-34 — Delegated sign-in stop behavior" — created and verified by read-back Dec 15, 2026.
