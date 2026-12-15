# US-FW-059 — An image and graphics specialist role with its own configured LLM

**Story:** As a CEO running a Spokbot crew, I want a dedicated image and graphics specialist role on the team whose own configured LLM is chosen for image, photo, and graphics work, so that directives to produce, edit, or fine-tune images, photos, and graphics are handled by a specialist running the model best suited to that craft — which may be an entirely different model from the one chosen for any other specialist — instead of a generalist role on the crew default.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-139-image-graphics-specialist-role.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-059.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-059.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/image-specialist-role.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/imageSpecialistRole.js`
lands and directive routing consults it. The contract the
tests pin:

- the specialist role's id is `image-specialist`, a roster
  role like any other, carrying the `image` specialty;
- `isImageDirective(directive)` recognizes directives
  whose work is producing, editing, or fine-tuning images,
  photos, or graphics (a declared image work type, any
  image operation);
- `selectRoleForDirective(directive, roster)` routes an
  image directive to the image specialist when the roster
  includes one, never routes a non-image directive to it,
  and never names the specialist when the roster has none
  (the directive then follows today's normal routing);
- the specialist's model comes from the same per-role
  configuration as every role (US-FW-053/US-FW-057): its
  configured LLM is independent of other roles' assignments
  — including the video specialist's — and of the crew
  default;
- the specialist also SHIPS with a curated best-fit
  default assignment (US-FW-062): with no operator
  configuration at all, its effective model is the shipped
  assignment, not the crew default; an operator override
  replaces the shipped default through the same per-role
  configuration, and removing the override restores the
  shipped default;
- a finished image task has a deliverable contract,
  checked by `validateImageDeliverable(result)`: it
  returns a media file AND a verification record (what was
  checked — e.g. dimensions, format, the requested edit
  applied); a result missing either is not complete, and
  the check names what is missing.

**Background:** Jesse's direction, 2026-11-30: "Let's do
the same with someone that does the same type of thing for
just images and photos and graphics. This may be an
entirely different LLM." This is the direct sibling of the
video production specialist (US-FW-058): the crew's roster
today (11 roles) has no image specialist, so image work —
the graphics, thumbnails, and photo edits the operation
produces daily — is handled by generalist roles on
whatever model the crew default assigns. Per-role LLM
configuration (US-FW-053) and its build-queue consumption
(US-FW-057) make a specialist meaningful only if the role
exists, routing sends image work to it, and its model
assignment is its own. This story files that role and its
routing and deliverable contracts, tests-first. Queued
behind the Gate 3 fix loop with the rest of the per-role
LLM line; no implementation is part of this filing.

**Acceptance criteria:**

1. Given a roster that includes the image specialist role, When a directive to produce an image, photo, or graphic is routed, Then it is assigned to the image specialist role.
2. Given a roster that includes the image specialist role, When a directive to edit or fine-tune an existing image, photo, or graphic is routed, Then it is assigned to the image specialist role.
3. Given a directive whose work is not image work (research, code, copy, video, or any other work type), When it is routed, Then it is never assigned to the image specialist role.
4. Given per-role configuration where the image specialist has its own configured LLM, When the specialist's effective model is resolved, Then it is the specialist's configured model, independent of other roles' overrides — including the video specialist's — and of the crew default.
5. Given a roster with no image specialist role, When an image directive is routed, Then the specialist is never named as its assignee and the directive follows the normal routing path.
6. Given a finished image task, When its deliverable is checked, Then it is complete only when it returns both a media file and a verification record; a result missing the file or missing the verification is reported incomplete, naming what is missing.
7. Given a fresh crew with no operator model configuration, When the image specialist's effective model is resolved, Then it is the specialist's shipped best-fit default assignment, not the crew default; an operator override replaces the shipped default, and removing the override restores it.

## Tracking

- GitHub: `stories/US-FW-059-image-graphics-specialist-role.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
