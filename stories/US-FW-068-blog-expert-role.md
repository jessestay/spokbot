# US-FW-068 — A Blog Expert role with a BuzzFeed-editor pass and the no-customer guardrail

**Story:** As a CEO running a Spokbot crew, I want a dedicated Blog Expert role on the team, running its own configured LLM chosen for editorial work, so that every blog draft is reviewed with a BuzzFeed editor's skillset — eye-catching titles built on curiosity, specificity, and stakes; a hook that lands in the first two lines; retention structure that captures the reader the entire way — and the no-customer-mention guardrail is enforced, before any post is presented as ready, instead of blog drafts shipping on a generalist's once-over.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-148-blog-expert-role.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-068.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-068.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/blog-expert-role.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/blogExpertRole.js`
lands and directive routing consults it. The contract the
tests pin:

- the specialist role's id is `blog-expert`, a roster
  role like any other, carrying the `blog` specialty;
- `isBlogDirective(directive)` recognizes directives
  whose work is reviewing or edit-passing a blog draft
  (a declared blog work type, operation review |
  edit-pass);
- `selectRoleForDirective(directive, roster)` routes a
  blog directive to the Blog Expert when the roster
  includes one, never routes a non-blog directive to it,
  and never names the specialist when the roster has none
  (the directive then follows today's normal routing);
- the specialist's model comes from the same per-role
  configuration as every role (US-FW-053/US-FW-057): its
  configured LLM is independent of other roles' assignments
  — including the image and video specialists' — and of
  the crew default;
- the specialist also SHIPS with a curated best-fit
  default assignment (US-FW-062): with no operator
  configuration at all, its effective model is the shipped
  assignment, not the crew default; an operator override
  replaces the shipped default through the same per-role
  configuration, and removing the override restores the
  shipped default;
- a finished blog review has a deliverable contract,
  checked by `validateBlogExpertPass(pass)`: the recorded
  pass is complete only when it carries at least three
  title options with a chosen title, a hook check, retention
  notes, and a guardrail check recorded clean; a pass
  missing any element is not complete, and the check names
  what is missing;
- the guardrail is enforced, not attested:
  `scanForCustomerMentions(text, identifiers)` returns
  every known customer/potential-customer name or
  identifying detail present in a draft, and a pass whose
  guardrail check is not clean (hits found, or the check
  never ran) can never validate as complete — it fails
  naming the guardrail until the draft is anonymized.

**Background:** Jesse's directions, 2026-11-30: "I'd like
a blog expert role for things like this to pass through
with the skillset of a Buzzfeed editor: eye catching
titles, and content that captures you the entire way.
Every blog post moving forward including this one should
be passed by you inheriting these skills. It should also
be a role in spokbot that works the same way." And, the
same evening: "never, ever mention a customer or potential
customer in any type of public content, whatsoever!" The
immediate occasion was the Nov 30 blog post, whose first
draft named a real customer with her signup timestamp; the
Muse-side blog-expert skill
(the operator's `blog-expert` skill, `custom-skills/blog-expert/SKILL.md` in the operator workspace) now
gates every post, and this story files the same pass as a
Spokbot role so the crew runs it the same way. The pass
layers under Jesse's standing blog rules — Gary Halbert
voice, significance-first, claim in the first sentences,
no fabrication — which the role enforces alongside the
BuzzFeed craft layer; craft never licenses inventing or
exaggerating a fact. Queued behind the Gate 3 fix loop
with the rest of the per-role LLM line; no implementation
is part of this filing.

**Acceptance criteria:**

1. Given a roster that includes the Blog Expert role, When a directive to review a blog draft is routed, Then it is assigned to the Blog Expert role.
2. Given a roster that includes the Blog Expert role, When a directive to run an edit pass on a blog draft is routed, Then it is assigned to the Blog Expert role.
3. Given a directive whose work is not blog work (research, code, copy, image, video, legal, or any other work type), When it is routed, Then it is never assigned to the Blog Expert role.
4. Given per-role configuration where the Blog Expert has its own configured LLM, When the specialist's effective model is resolved, Then it is the specialist's configured model, independent of other roles' overrides — including the image and video specialists' — and of the crew default.
5. Given a roster with no Blog Expert role, When a blog directive is routed, Then the specialist is never named as its assignee and the directive follows the normal routing path.
6. Given a finished blog review, When its recorded pass is checked, Then it is complete only when it carries at least three title options with a chosen title, a hook check, retention notes, and a guardrail check recorded clean; a pass missing any element is reported incomplete, naming what is missing.
7. Given a blog draft containing a customer or potential-customer name or identifying detail, When the guardrail scan runs, Then every such mention is returned, and no pass over that draft can be recorded clean until the mentions are anonymized.
8. Given a fresh crew with no operator model configuration, When the Blog Expert's effective model is resolved, Then it is the specialist's shipped best-fit default assignment, not the crew default; an operator override replaces the shipped default, and removing the override restores it.

## Tracking

- GitHub: `stories/US-FW-068-blog-expert-role.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
