# US-DS-37 — Every credential has a name and a recorded home

**Story:** As the data owner, I want every credential Worf knows about to carry a structured home kind in the registry — `browser`, `os-vault`, `token`, `external`, or (legacy, retiring) `worf-store` — so that any agent can learn where a secret lives and how it may be used without any value ever being in play.

**Difficulty:** 5 points.

**Context:** This story extends US-DS-18 (metadata-only registration); every US-DS-18 rule stands unchanged — metadata-only payloads, value-like fields refused by name, duplicates refused, entries start UNVERIFIED. US-DS-37 adds the structured home kind and the rejection flag that US-DS-38's reconciliation needs.

## Acceptance criteria

1. Given an owner registers a credential with a home kind, When the entry is read back through `list_inventory`, Then it shows the key, its class, its location descriptor, and its home kind, and it starts UNVERIFIED.
2. Given a registration naming a home kind outside the known set, When it is submitted, Then Worf returns `blocked` with reason `invalid_location_kind` and stores nothing.
3. Given an entry registered before home kinds existed, When it is read back, Then it reports home kind `external` and no value-like field is accepted onto it.
4. Given a registered externally-held credential, When a definitive rejection is reported for it, Then the entry carries the flag, the rejection class, and the time, and the flag clears only by the owner's act.

## Tests

- `tests/us-ds-37-registry-homes.feature`
- `tests/worf-delegation-tests.ps1`

## Tracking

- GitHub: `steward/stories/US-DS-37.md` in the Spokbot framework repository.
- Vikunja: task 2805 (project 2), "US-DS-37 — Every credential has a name and a recorded home" — created and verified by read-back Dec 15, 2026.
- Captain's Log: card 2806 (project 45), "US-DS-37 — Every credential has a name and a recorded home" — created and verified by read-back Dec 15, 2026.
