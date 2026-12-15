# US-FW-062 — Roles ship with best-fit default LLM assignments

**Story:** As a Spokbot operator, I want every role in the shipped roster to carry a curated default model assignment chosen as the best fit for that role's work at ship time, so that a fresh crew is already specialized before anyone configures anything.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-142-shipped-best-fit-role-model-defaults.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-062.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-062.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/shipped-role-defaults.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/shippedRoleModels.js`
lands and per-role resolution (`utils/roleModel.js`,
US-FW-053) and queue dispatch (`utils/queueModelDispatch.js`,
US-FW-057) consult it. The contract the tests pin:

- the shipped assignments are DATA, exported as
  `SHIPPED_ROLE_MODELS` (role id → model) from the planned
  module, versioned with the product in its shipped
  configuration — not hard-coded in routing logic;
- `shippedModelFor(roleId)` reads a role's shipped
  assignment from that data (null when the role has none);
- `validateShippedCoverage(roster)` reports every roster
  role that lacks a shipped assignment, by name;
- resolution precedence in `resolveRoleModel` (US-FW-053)
  becomes: operator override → shipped default → crew
  default, and the resolution's `source` names which one
  supplied the model — the source values gain
  `shipped-default` alongside `role` and `default`;
- queue dispatch receipts (US-FW-057) record that same
  source, so a run's receipt shows whether its model came
  from the shipped default, an operator override, or the
  crew-default fallback;
- the coverage includes the specialist roles: the video
  specialist `video-producer` (US-FW-058) and the image
  specialist `image-specialist` (US-FW-059) each ship with
  their own assignment, as do the existing `lawyer`
  (US-FW-060) and `cfo` (US-FW-061) roles. US-FW-058 is
  NOT rewritten; this story's tests assert the video
  specialist's shipped coverage directly.

**Background:** Jesse's direction, 2026-11-30: "I think
these should all ship by default configured with the best
LLM for each role at the time." Recorded interpretation:
the shipped defaults are curated and versioned with the
product — "best at the time" means best at ship time, as
chosen by the product's maintainers; they change when the
product updates, never silently under a running crew.
Without this story, per-role LLM configuration
(US-FW-053/US-FW-057) only specializes a crew after an
operator does the work; with it, specialization is the
out-of-box state and operator configuration is the
adjustment, not the prerequisite. This story is
cross-cutting: it covers every role in the shipped roster
(the 11 current roles plus the video and image
specialists), and each specialist story in this batch
(US-FW-059/060/061) carries the matching per-role
criterion. Queued behind the Gate 3 fix loop with the
rest of the per-role LLM line; no implementation is part
of this filing.

**Acceptance criteria:**

1. Given a fresh crew with zero operator model configuration, When any roster role's effective model is resolved, Then it is that role's shipped best-fit assignment, not the crew default.
2. Given the shipped product, When its model assignments are inspected, Then every role's shipped assignment is data in the shipped configuration, versioned with the product, and no routing logic hard-codes a role's model.
3. Given a role with a shipped default assignment and an operator override for that role, When the role's effective model is resolved, Then the operator override wins over the shipped default; removing the override restores the shipped default.
4. Given any dispatched directive, When its run receipt is reviewed, Then the receipt records whether the model used came from the shipped default, an operator override, or the crew-default fallback.
5. Given the shipped roster, When the video specialist role's assignment is checked, Then the video specialist ships with its own best-fit default assignment, covered by this story without modifying US-FW-058.

## Tracking

- GitHub: `stories/US-FW-062-shipped-best-fit-role-model-defaults.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
