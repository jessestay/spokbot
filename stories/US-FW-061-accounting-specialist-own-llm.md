# US-FW-061 — The existing CFO role runs on its own domain-chosen LLM for accounting work

**Story:** As a CEO running a Spokbot crew, I want the team's existing CFO role to run on its own configured LLM chosen for accounting and finance work, so that accounting directives — reconciliations, bookkeeping closes, financial reports — are handled by the CFO on the model best suited to that work instead of whatever model the crew default assigns.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-141-accounting-specialist-own-llm.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-061.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-061.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/accounting-specialist-role.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/accountingSpecialistRole.js`
lands and directive routing consults it. The contract the
tests pin:

- the accounting specialist is the EXISTING roster role
  `cfo` (agents/cfo.js, Business Income Coach — revenue
  optimization, SaaS metrics, tax strategy, financial
  planning, with tool-verified finance figures), carrying
  the `accounting` specialty; this story creates no
  duplicate finance role;
- `isAccountingDirective(directive)` recognizes
  directives whose work is accounting (a declared
  accounting work type: reconcile, report, or close
  operations);
- `selectRoleForDirective(directive, roster)` routes an
  accounting directive to the CFO when the roster includes
  it, never routes a non-accounting directive to it, and
  never names it when the roster has none (the directive
  then follows today's normal routing);
- the CFO's model comes from the same per-role
  configuration as every role (US-FW-053/US-FW-057): its
  configured LLM is independent of other roles' assignments
  and of the crew default;
- the CFO also SHIPS with a curated best-fit default
  assignment (US-FW-062): with no operator configuration
  at all, its effective model is the shipped assignment,
  not the crew default; an operator override replaces the
  shipped default through the same per-role configuration,
  and removing the override restores the shipped default;
- a finished accounting task has a deliverable contract,
  checked by `validateAccountingDeliverable(result)`: it
  returns the figures AND the source records they
  reconcile to (the accounts, statements, or transactions
  behind the numbers); a result missing either is not
  complete, and the check names what is missing — figures
  with no reconciled source are never silently accepted.

**Background:** Jesse's direction, 2026-11-30: "and maybe
another for accounting." Roster check (2026-11-30, both
the framework mirror and the staging soak tree): the crew
already has a finance role — agents/cfo.js, role id
`cfo`, one of the 11 roster roles, already wired to verify
finance figures through tools rather than invent them —
so like the Lawyer (US-FW-060) and unlike the new video
(US-FW-058) and image (US-FW-059) specialists, this story
does NOT create a role. What the CFO lacks for accounting
work is a routing contract that sends accounting
directives to it (and never sends it anything else), an
accounting deliverable contract, and its own
domain-chosen LLM assignment through the per-role
configuration (US-FW-053/US-FW-057). This story files
exactly that, tests-first. Queued behind the Gate 3 fix
loop with the rest of the per-role LLM line; no
implementation is part of this filing.

**Acceptance criteria:**

1. Given a roster that includes the CFO role, When a directive to reconcile accounts is routed, Then it is assigned to the CFO role.
2. Given a roster that includes the CFO role, When a directive to produce a financial report or close the books is routed, Then it is assigned to the CFO role.
3. Given a directive whose work is not accounting (research, code, copy, image, video, legal, or any other work type), When it is routed, Then it is never assigned to the CFO role.
4. Given per-role configuration where the CFO has its own configured LLM, When the CFO's effective model is resolved, Then it is the CFO's configured model, independent of other roles' overrides and of the crew default.
5. Given a roster with no CFO role, When an accounting directive is routed, Then the CFO is never named as its assignee and the directive follows the normal routing path.
6. Given a finished accounting task, When its deliverable is checked, Then it is complete only when it returns both the figures and the source records they reconcile to; a result missing the figures or missing the source records is reported incomplete, naming what is missing.
7. Given a fresh crew with no operator model configuration, When the CFO's effective model is resolved, Then it is the CFO's shipped best-fit default assignment, not the crew default; an operator override replaces the shipped default, and removing the override restores it.

## Tracking

- GitHub: `stories/US-FW-061-accounting-specialist-own-llm.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
