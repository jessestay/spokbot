# US-FW-057 — Build-queue directives execute on each role's configured LLM

**Story:** As a CEO running a Spokbot crew, I want each directive taken from the build queue to be executed by its role on that role's configured LLM, so that every piece of queued work runs on the model chosen for the role doing it, with the model actually used recorded on the run's receipt.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-137-per-role-llm-choice-in-build-queue.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-057.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-057.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/per-role-llm-queue.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/queueModelDispatch.js`
lands and the queue's dispatch path consults it. The contract
the tests pin:

- `planQueueDispatch({ roleId, config, availableModels })`
  answers, at dispatch time and from configuration alone,
  which model a queued directive for a role will execute
  on, returning `{ ok, roleId, model, source, fallback,
  fallbackReason, receipt }`:
  - a role with an explicit configured model dispatches on
    that model, with receipt source `role`;
  - a role with no explicit model dispatches on the global
    default local LLM, with receipt source `default`;
  - the plan is computed from the configuration as it
    stands when the directive is dispatched, so a saved
    configuration change governs the NEXT directive with
    no restart and no code change (the US-FW-053
    configuration-as-single-source-of-truth design);
  - an override naming an unavailable model dispatches on
    the global default instead, and the receipt records
    `fallback: true` with the reason — the swap is always
    visible, never silent, and the receipt never names the
    unavailable override as the model used;
  - if the global default model itself is unavailable, the
    plan fails visibly (`ok: false`, an error naming the
    default model) rather than silently substituting any
    other model;
  - every plan carries a receipt naming the role, the
    model actually used, and the source of that choice, so
    the run's log shows which LLM did the work.

**Background:** US-FW-053 (filed 2026-11-29) established
per-role LLM configuration: each role may run its own
configured LLM, defaulting to the global default local LLM,
with configuration as the single source of truth. That
story's layer is the resolution contract — which model a
role runs on, answered from configuration. This story is
the consumption layer: the build queue is where directives
actually become work, and nothing yet guarantees that the
queue's dispatch honors the per-role assignment when it
hands a directive to a role, or that the run's receipt
records the model that did the work. Jesse's direction,
2026-11-30: the per-role choice must be integrated in the
build queue as a user test with stories and BDD/TDD, so a
role's queued tasks demonstrably run on that role's model.
Queued behind the Gate 3 fix loop, per the standing
priority US-FW-053 already carries; no implementation is
part of this filing.

**Acceptance criteria:**

1. Given a role with an explicit per-role model configured, When a directive for that role is dispatched from the build queue, Then the directive executes on the configured model and the run's receipt records that model with source `role`.
2. Given a role with no per-role model configured, When a directive for that role is dispatched from the build queue, Then the directive executes on the global default local LLM and the run's receipt records the default with source `default`.
3. Given a saved configuration change to a role's model between two dispatches, When the next directive for that role is dispatched, Then it executes on the newly configured model, with no restart and no code change.
4. Given a role whose configured override model is unavailable, When a directive for that role is dispatched, Then the directive executes on the global default, the receipt records the fallback and its reason, and the receipt never names the unavailable override as the model used.
5. Given the global default model itself is unavailable, When a directive is dispatched, Then dispatch fails visibly with an error naming the default model, and no substitute model is silently chosen.
6. Given any dispatched directive, When its run receipt is reviewed, Then the receipt names the role, the model actually used, and the source of the choice (`role`, `default`, or `fallback`).
7. Given two roles where only one has a per-role override, When directives for both are dispatched, Then only the overridden role's dispatch uses the override model; the other role's dispatch is unaffected.

## Tracking

- GitHub: `stories/US-FW-057-per-role-llm-choice-in-build-queue.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
