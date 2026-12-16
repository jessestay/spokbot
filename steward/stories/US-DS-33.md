# US-DS-33 — Sign-in by browser autofill delegation

**Story:** As a crew agent, I want Worf to sign me in to a website by directing the browser to its login page and letting the browser's own native default autofill enter the credential, so that the sign-in happens without Worf — or I — ever holding, seeing, typing, or transmitting the password.

**Difficulty:** 8 points.

**Context:** The credential-delegation design (owner's direction, Dec 15, 2026): the agent never holds passwords. This flow is browser-agnostic by design — whatever browser the owner runs, using that browser's native autofill and its own password store; Worf names no browser, calls no browser-specific hook, and never opens a browser's credential database. It extends US-DS-18's registry and inherits the audit-purity rule of US-DS-03/US-DS-17 and the policy rules of US-DS-02/US-DS-09. Spokbot is local-first by default and LLM-agnostic by role; nothing here hard-codes a browser, an operating system, or a model.

## Acceptance criteria

1. Given a registered key whose registry home kind is `browser`, When an owner-tier `browser_signin` request names the key and its login page and the browser reports the signed-in state after autofill had its window, Then Worf returns `done` and the audit line records the key name, the action, and the outcome only.
2. Given a `browser_signin` request has run to any outcome, When the receipt, the audit log, and every file Worf wrote are inspected, Then no password, substring of a password, or credential value appears in any of them.
3. Given a crew-tier `browser_signin` request, When policy evaluates it, Then it is blocked with reason `owner_required` before any navigation is directed.
4. Given a registered key whose home kind is not `browser`, When a `browser_signin` request names it, Then Worf returns `blocked` with reason `wrong_home` and directs no navigation.
5. Given any conforming browser the owner runs, When the flow runs, Then Worf's behavior is identical, because Worf names no browser, calls no browser-specific hook, and never opens a browser's credential database.

## Tests

- `tests/us-ds-33-autofill-delegation.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-33.md` in the Spokbot framework repository.
- Vikunja: task 2797 (project 2), "US-DS-33 — Sign-in by browser autofill delegation" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2798 (project 45), "US-DS-33 — Sign-in by browser autofill delegation" — created and verified by read-back Dec 15, 2026.
