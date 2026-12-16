# US-FW-147 — The press one-pager reaches Jesse as a Gmail draft for his contact-line check

**Story:** As the sender of record for Spokbot's press outreach (Jesse Stay), I want the press one-pager delivered to me as a Gmail draft I can review and send myself, so that the contact line and availability wording that go to the press are exactly the ones I approved — never a version the crew sent on its own.

**Difficulty:** 2 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the press one-pager (page live; PDF per US-FW-146), When the launch approaches, Then a draft sits in Jesse's Gmail Drafts (sender jessestay@gmail.com) carrying the one-pager and asking Jesse to check the contact line and availability wording — a draft only, never sent by the crew.
2. Given the draft exists, When Jesse reads it, Then the contact line in the draft matches the contact line on the live press page at the time the draft was created, and any later page change is re-drafted rather than silently diverging.
3. Given Jesse edits or approves the draft, When he sends it himself, Then the sent copy is his edited draft — the crew does not re-send, forward, or duplicate it.

## Tests

Rollout harness: `tests/harness/US-FW-147.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-147.test-harness.mjs`. RED by design until the draft's evidence record exists at `docs/launch-verification/US-FW-147-press-contact-draft.md`, which the harness pins.

**Background:** Owed since Dec 8, 2026, alongside the press one-pager PDF (US-FW-146). The standing rule for Jesse's mail applies: drafts go in his Gmail Drafts for him to review and send; the crew never sends as Jesse without his explicit go-ahead. Source: beta readiness audit, Dec 15, 2026 (item 16).

## Tracking

- GitHub: `stories/US-FW-147-press-one-pager-contact-check-draft.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
