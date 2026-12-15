# US-FW-053 — Each role can run on its own configured LLM, defaulting to the global default

**Story:** As a person running a Spokbot crew, I want each role to be able to run on a different LLM when I choose one for it in the configuration settings — while every role without its own choice keeps using the one default local LLM chosen for the whole crew — so that each role can use the model best suited to its work (a stronger reasoner for the CTO, a faster model for high-volume roles) without forcing one model on the entire team.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-133-per-role-llm-configuration.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-053.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-053.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/per-role-llm-resolution.test.js`
(jest) — to be written tests-first (Nov 20 BDD/TDD rule) before
any implementation; RED until the planned per-role model
resolution lands in the model-selection path the agents
share. The contract the tests will pin:

- a single resolution function answers "which model does
  role X run on" from configuration alone: the role's own
  configured model when one is set, otherwise the global
  default local LLM;
- configuration is the single source of truth for model
  assignment (the settings surface described in MODELS.md),
  so a later CEO-driven reassignment is a configuration
  change, never a code change;
- an override naming a model that is unavailable or fails
  to load resolves to the global default and records the
  fallback — a role never silently runs on an unintended
  model and never hard-fails a directive over its override.

**Background:** Jesse's direction, 2026-11-29: "I want every
role on a per role basis to be able to have a different LLM
if desired — default to the default local LLM that's chosen
for all of them, but you could choose others as well, that
can be configured in the configuration settings in some way.
And maybe in the future the CEO can even change those based
on the best LLM for the particular role or skill set of the
role." This extends Spokbot's LLM-agnostic positioning from
the crew level down to the role level: the framework already
treats the model as replaceable configuration (MODELS.md);
today the choice is effectively crew-wide. Phase 2 (future,
not part of this story's build): the CEO Bot proposes or
applies per-role reassignments based on observed role
performance — that phase consumes this story's configuration
surface and adds its own story when scheduled.

**Acceptance criteria:**

1. Given no per-role model override is configured for a role, When that role handles a directive, Then it runs on the global default local LLM chosen for the crew.
2. Given a per-role model override is configured for one role, When that role handles a directive, Then it runs on its configured model, and every other role's model choice is unaffected.
3. Given a per-role override that is later cleared in configuration, When that role next handles a directive, Then it runs on the global default again, with no code change required at any point.
4. Given a configuration change to a role's model, When the change is saved, Then it takes effect for that role's subsequent work without editing agent code.
5. Given an override naming a model that is unavailable or fails to load, When the role starts work, Then it falls back to the global default model and the fallback is recorded where the operator can see it — the directive still completes and the role is never reported as running on the override model.
6. Given the configuration settings surface, When an operator reviews model assignments, Then the effective model for every role (override or inherited default) is visible in that one place.

## Tracking

- GitHub: `stories/US-FW-053-per-role-llm-configuration.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
