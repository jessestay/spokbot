# US-FW-138 — Release engineering: versioned releases, a changelog, and a contributor on-ramp

**Story:** As a contributor evaluating or adopting the open-source
Spokbot framework, I want the framework released under explicit
semantic versions with a changelog that says what changed and a
contributor guide that explains how to take a story from the
backlog to done, so that I can pin a known version, judge whether
an upgrade is safe, and contribute without oral history.

**Difficulty:** 5 points.

**Acceptance criteria:**

1. Given the framework tree, When a release is cut, Then the
   release carries a semantic version recorded in the repository
   (a version file and a git tag with the same value), and no
   release artifact exists whose version cannot be traced to a
   tag.
2. Given a new release, When a reader opens the changelog, Then
   every story delivered since the previous release is named by
   story ID with a one-line outcome, and any breaking change is
   marked as breaking with its migration note.
3. Given a contributor who was not in the room, When they open
   the contributor guide, Then it explains the story standard
   (statement, Fibonacci difficulty, Given/When/Then criteria),
   the tests-first rule, the four-way tracking record, and the
   exact commands that run the project gate, with no
   machine-specific absolute paths.
4. Given a version bump that changes instance-facing behavior
   (instance layout, config precedence, or state format), When
   the release is prepared, Then the changelog entry names the
   affected instance surface and points at the upgrade story
   (US-FW-139) instead of leaving the change implicit.
5. Given the repository, When the story-completeness gate runs,
   Then the version file, the changelog, and the contributor
   guide all exist — their absence is a gate failure, not a
   documentation wish.

**Tests:** Rollout harness (Dec 15, 2026): `tests/harness/US-FW-138.test-harness.mjs` — criterion-evidence checks over the artifacts named in this story; run `node --test tests/harness/US-FW-138.test-harness.mjs`. RED by design until the release artifacts land: as of Dec 15, 2026 the framework tree has no version file, no `CHANGELOG.md`, and no `CONTRIBUTING.md` (verified by directory listing during the story-completeness rollout).

**Background:** Authored Dec 15, 2026 in the story-completeness
rollout (Captain's Log card 2285). The lifecycle walk of the
framework backlog found install (US-FW-005), the story standard
itself (US-FW-003, US-FW-006, US-FW-007), and a public status
dashboard (US-FW-035) — but no story owned versioning, release
notes, or the contributor on-ramp that Jesse's Dec 11, 2026
GitHub-storage and contributor-readiness rule requires of every
project. This story is that missing record; it is backlog, not
built work, and its harness is RED until the artifacts exist.

## Tracking

- GitHub: `stories/US-FW-138-release-engineering.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`). This story was authored under rollout task 2285.
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; authored under rollout card 2285.
