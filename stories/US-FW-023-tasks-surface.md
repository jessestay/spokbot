# US-FW-023 — The tasks surface keeps substance and drops noise

**Story:** As a Spokbot operator, I want the tasks surface to tell
real work from chatter — short acknowledgements classified as
noise, substantive descriptions kept, and delegations tracked — so
that the board the team plans against reflects work, not every
message that happened to fly past.

**Difficulty:** 2 points.

**Tests:** `slack-agents/tests/tasks.test.js` (jest, slack-agents root suite).

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-023.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-023.test-harness.mjs`.

**Background:** F12 step C (story-linking). The tasks module's
classification half: isNoise separates short acks from substantive
work descriptions (longer acks that describe work are kept), and
trackDelegation records delegation traffic for the surface.
Criteria are derived from the suite's assertions; no suite was
rewritten.

**Acceptance criteria:**

1. Given a short acknowledgement, When it is classified, Then it
   is noise; given a substantive work description — including a
   longer acknowledgement that describes work — Then it is kept.
2. Given a delegation, When it is tracked, Then the tasks surface
   records it for the board.

## Tracking

- GitHub: `stories/US-FW-023-tasks-surface.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
