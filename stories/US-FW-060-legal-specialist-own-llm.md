# US-FW-060 — The existing Lawyer role runs on its own domain-chosen LLM

**Story:** As a CEO running a Spokbot crew, I want the team's existing Lawyer role to run on its own configured LLM chosen for legal work, so that legal directives — contract review, legal analysis, compliance questions — are handled by the Lawyer on the model best suited to legal reasoning instead of whatever model the crew default assigns.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-140-legal-specialist-own-llm.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-060.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-060.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/legal-specialist-role.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/legalSpecialistRole.js`
lands and directive routing consults it. The contract the
tests pin:

- the legal specialist is the EXISTING roster role
  `lawyer` (agents/lawyer.js, Elite Business Lawyer —
  legal strategy, contract review, compliance monitoring,
  IP protection), carrying the `legal` specialty; this
  story creates no duplicate legal role;
- `isLegalDirective(directive)` recognizes directives
  whose work is legal (a declared legal work type:
  review, analyze, or draft operations);
- `selectRoleForDirective(directive, roster)` routes a
  legal directive to the Lawyer when the roster includes
  it, never routes a non-legal directive to it, and never
  names it when the roster has none (the directive then
  follows today's normal routing);
- the Lawyer's model comes from the same per-role
  configuration as every role (US-FW-053/US-FW-057): its
  configured LLM is independent of other roles' assignments
  and of the crew default;
- the Lawyer also SHIPS with a curated best-fit default
  assignment (US-FW-062): with no operator configuration
  at all, its effective model is the shipped assignment,
  not the crew default; an operator override replaces the
  shipped default through the same per-role configuration,
  and removing the override restores the shipped default;
- a finished legal task has a deliverable contract,
  checked by `validateLegalDeliverable(result)`: it
  returns the document or analysis AND its sources or
  citations (the authorities, clauses, or records the work
  rests on); a result missing either is not complete, and
  the check names what is missing — a legal answer with no
  cited basis is never silently accepted.

**Background:** Jesse's direction, 2026-11-30: "Then one
for law." Roster check (2026-11-30, both the framework
mirror and the staging soak tree): the crew already has a
Lawyer — agents/lawyer.js, role id `lawyer`, one of the
11 roster roles — so unlike the video (US-FW-058) and
image (US-FW-059) specialists, this story does NOT create
a role. What the Lawyer lacks is what those stories give
their new roles: a routing contract that sends legal
directives to it (and never sends it anything else), a
deliverable contract, and its own domain-chosen LLM
assignment through the per-role configuration
(US-FW-053/US-FW-057). This story files exactly that,
tests-first. Queued behind the Gate 3 fix loop with the
rest of the per-role LLM line; no implementation is part
of this filing.

**Acceptance criteria:**

1. Given a roster that includes the Lawyer role, When a directive to review a contract is routed, Then it is assigned to the Lawyer role.
2. Given a roster that includes the Lawyer role, When a directive to analyze a legal or compliance question is routed, Then it is assigned to the Lawyer role.
3. Given a directive whose work is not legal (research, code, copy, image, video, accounting, or any other work type), When it is routed, Then it is never assigned to the Lawyer role.
4. Given per-role configuration where the Lawyer has its own configured LLM, When the Lawyer's effective model is resolved, Then it is the Lawyer's configured model, independent of other roles' overrides and of the crew default.
5. Given a roster with no Lawyer role, When a legal directive is routed, Then the Lawyer is never named as its assignee and the directive follows the normal routing path.
6. Given a finished legal task, When its deliverable is checked, Then it is complete only when it returns both the document or analysis and its sources or citations; a result missing the document or missing the citations is reported incomplete, naming what is missing.
7. Given a fresh crew with no operator model configuration, When the Lawyer's effective model is resolved, Then it is the Lawyer's shipped best-fit default assignment, not the crew default; an operator override replaces the shipped default, and removing the override restores it.

## Tracking

- GitHub: `stories/US-FW-060-legal-specialist-own-llm.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
