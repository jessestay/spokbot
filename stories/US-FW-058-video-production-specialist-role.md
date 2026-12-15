# US-FW-058 — A video production specialist role with its own configured LLM

**Story:** As a CEO running a Spokbot crew, I want a dedicated video producer and editor role on the team whose own configured LLM is chosen for video work, so that directives to produce, edit, or fine-tune short-form video are handled by a specialist running the model best suited to that craft instead of a generalist role on the crew default.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-138-video-production-specialist-role.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-058.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-058.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/video-specialist-role.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/videoSpecialistRole.js`
lands and directive routing consults it. The contract the
tests pin:

- the specialist role's id is `video-producer`, a roster
  role like any other, carrying the `video` specialty;
- `isVideoDirective(directive)` recognizes directives
  whose work is producing, editing, or fine-tuning video
  (a declared video work type, any video operation);
- `selectRoleForDirective(directive, roster)` routes a
  video directive to the video specialist when the roster
  includes one, never routes a non-video directive to it,
  and never names the specialist when the roster has none
  (the directive then follows today's normal routing);
- the specialist's model comes from the same per-role
  configuration as every role (US-FW-053/US-FW-057): its
  configured LLM is independent of other roles' assignments
  and of the crew default;
- a finished video task has a deliverable contract,
  checked by `validateVideoDeliverable(result)`: it
  returns a media file AND a verification record (what was
  checked — e.g. duration, orientation, captions); a
  result missing either is not complete, and the check
  names what is missing.

**Background:** Jesse's direction, 2026-11-30: "A role on
the team could specifically be an expert in producing and
editing and fine tuning these types of videos that only
this type of LLM is good at." The crew's roster today
(11 roles) has no video specialist: video work — the
sung-shorts companions, screencasts, and diary videos the
operation already produces weekly — is handled by
generalist roles on whatever model the crew default
assigns. Spokbot's per-role LLM configuration (US-FW-053)
and its build-queue consumption (US-FW-057) make a
specialist meaningful only if the role exists, routing
sends video work to it, and its model assignment is its
own. This story files that role and its routing and
deliverable contracts, tests-first. Queued behind the
Gate 3 fix loop with the rest of the per-role LLM line;
no implementation is part of this filing.

**Acceptance criteria:**

1. Given a roster that includes the video specialist role, When a directive to produce a video is routed, Then it is assigned to the video specialist role.
2. Given a roster that includes the video specialist role, When a directive to edit or fine-tune an existing video is routed, Then it is assigned to the video specialist role.
3. Given a directive whose work is not video (research, code, copy, or any other work type), When it is routed, Then it is never assigned to the video specialist role.
4. Given per-role configuration where the video specialist has its own configured LLM, When the specialist's effective model is resolved, Then it is the specialist's configured model, independent of other roles' overrides and of the crew default.
5. Given a roster with no video specialist role, When a video directive is routed, Then the specialist is never named as its assignee and the directive follows the normal routing path.
6. Given a finished video task, When its deliverable is checked, Then it is complete only when it returns both a media file and a verification record; a result missing the file or missing the verification is reported incomplete, naming what is missing.

## Tracking

- GitHub: `stories/US-FW-058-video-production-specialist-role.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
