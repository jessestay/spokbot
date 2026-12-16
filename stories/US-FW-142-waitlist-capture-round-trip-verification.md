# US-FW-142 — The waitlist signup path is proven end to end: a test signup lands, is read back, and is removed

**Story:** As a Spokbot launch operator, I want the waitlist capture path proven by a fresh round trip — a test signup submitted through the real form, read back in FluentCRM with its fields stored and its first email logged, then removed — so that launch traffic is never sent into a capture path whose working state is assumed instead of measured.

**Difficulty:** 3 points.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the live waitlist page carrying the Agent Readiness Checklist offer form, When a fresh test signup is submitted through the real form with a marked test identity, Then the submission is accepted and the success state the page promises is shown.
2. Given the submitted test signup, When FluentCRM is read back under the waitlist tag (spokbot-waitlist, tag id 100), Then exactly one contact exists for the test identity with the submitted fields, including team_size, stored.
3. Given the read-back contact, When the funnel's Email 1 delivery (campaign 120) is checked, Then Email 1 is logged as sent to the test identity.
4. Given the verification is complete, When the test contact is deleted and the tag is re-read, Then the waitlist count returns to its pre-test value and the removal is recorded in the verification record.
5. Given any step above cannot be verified at its source, When the round trip is reported, Then that step is named unverified with the exact failure — the path is never reported working on a partial check.

## Tests

Rollout harness: `tests/harness/US-FW-142.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-142.test-harness.mjs`. RED by design until the verification record exists. This story's criteria are live-verification criteria: the repeatable harness is the round trip itself (submit → FluentCRM read-back → Email 1 log check → delete → count re-read), and its evidence record is `docs/launch-verification/US-FW-142-waitlist-round-trip.md`, which the harness pins.

**Background:** The waitlist stack (page, checklist, capture, funnel 26, tag 100, campaigns 119/120/121) has been live since Dec 8, 2026, and a Dec 8 round trip was verified with two test signups. The Dec 14, 2026 growth audit re-opened the path as gap G1 anyway: the tag has read 0 rows every day Dec 8–15, no verified signup survives, and no current record establishes the path works today. The Dec 15, 2026 beta readiness audit (Lane D) re-checked and left it UNVERIFIED: the page loads with the Dec 8 copy, but the form does not appear in fetched page text and no live submission was made. SP-G1 (US-FW-143) does not fire before this story verifies. Source: beta readiness audit, Dec 15, 2026 (gap G1).

## Tracking

- GitHub: `stories/US-FW-142-waitlist-capture-round-trip-verification.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call + the 25 staged launch-content drafts" (Captain's Log project 45), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 2105.
