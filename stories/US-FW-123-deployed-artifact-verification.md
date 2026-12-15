# US-FW-123 — Capability claims are verified against the deployed artifact, never the docs alone

**Story:** As a Spokbot owner, I want every capability claim about a tool the crew runs to be graded against the deployed artifact itself at a pinned version, so that no plan is built on documentation for a different tool or a newer version than the one actually running.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-203-artifact-verification.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-123.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-123.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/artifact-verification.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/artifactVerification.js`
lands. The contract the tests pin:

- `assessCapabilityClaim({ claim, docEvidence, artifactEvidence })`
  returns `'verified'` ONLY when artifact evidence exists —
  the deployed thing's own code, its help or version
  output, or its live configuration, at a pinned version.
  The claim carries an `artifactId` and the artifact
  evidence carries an `artifactId`, and the two must match:
  two projects sharing a name are different tools until
  proven identical, so evidence from a sibling project does
  not verify the claim.
- Documentation alone (doc evidence present, no matching
  artifact evidence) returns `'hypothesis'`; no evidence
  at all returns `'unsupported'`. Artifact evidence whose
  `artifactId` does not match the claim's falls back to
  exactly what the remaining evidence earns: `'hypothesis'`
  when doc evidence exists, `'unsupported'` when it does
  not.
- `preflightPlan({ steps, assumptions })` returns
  `{ ok: true }` only when every load-bearing assumption
  names a cheap read-only check step that appears in
  `steps`, is marked read-only, runs BEFORE the first step
  that consumes the assumption (a step that spends a scarce
  resource — login attempts, a one-shot test, the owner's
  time — or asks the owner for anything), and is marked as
  covering the consumer side too (does the deployed thing
  actually read the input), not just the input's shape.
  Otherwise it returns `{ ok: false, unchecked: [...] }`
  naming every assumption with no valid preflight, in the
  order the assumptions were given. An assumption is shaped
  `{ name, checkStep, firstConsumingStep, coversConsumer }`,
  naming steps by their `name` in `steps`; a step is shaped
  `{ name, readOnly }`.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation researches tools, reads their
documentation, and stages multi-step plans on what the
docs promise — and on Dec 11, 2026 a multi-day camera
bridge diagnosis, plus an errand the owner was sent on,
were built on web documentation for a tool whose deployed
version had none of the documented capability: the feature
appeared nowhere in the running code, and the check that
proved it (reading the deployed artifact) took minutes and
only happened at execution time. Spokbot has no such rule
today: nothing in this tree grades a capability claim, and
nothing forces a cheap read-only preflight — covering the
consumer side, not just the input's shape — ahead of a
step that spends a scarce resource or the owner's time.
This story is only that grading-and-preflight layer.
Wiring it into research and planning workflows follows in
the same fix loop.

**Acceptance criteria:**

1. Given a capability claim and artifact evidence from the deployed artifact with a matching artifact identity, When the claim is assessed, Then it is graded `verified`.
2. Given a capability claim and documentation evidence only, When the claim is assessed, Then it is graded `hypothesis`, never `verified`.
3. Given a capability claim and no evidence at all, When the claim is assessed, Then it is graded `unsupported`.
4. Given artifact evidence whose artifact identity does not match the claim's identity (a sibling project sharing the name) and documentation evidence, When the claim is assessed, Then it is graded `hypothesis` — the sibling's evidence does not verify this claim.
5. Given artifact evidence whose artifact identity does not match the claim's identity and no documentation evidence, When the claim is assessed, Then it is graded `unsupported`.
6. Given a plan whose every load-bearing assumption names a read-only check step ordered before its first consuming step and marked as covering the consumer side, When the plan is preflighted, Then the result is ok.
7. Given a plan with an assumption that names no check step, When the plan is preflighted, Then the result is not ok and names that assumption as unchecked.
8. Given a plan whose check step for an assumption is ordered at or after the first step that consumes the assumption, When the plan is preflighted, Then the result is not ok and names that assumption as unchecked.
9. Given a plan whose check for an assumption covers only the input's shape and not the consumer side, When the plan is preflighted, Then the result is not ok and names that assumption as unchecked.
10. Given a plan whose named check step is not a read-only step, When the plan is preflighted, Then the result is not ok and names that assumption as unchecked.

**Definition of Success:** No capability claim in Spokbot is called verified on documentation alone: verification requires evidence from the deployed artifact itself with a matching identity, sibling-project evidence earns at most a hypothesis, and any plan that would spend a scarce resource or the owner's time first passes a preflight proving every load-bearing assumption has a cheap read-only, consumer-side check ordered before its first consuming step.

## Tracking

- GitHub: `stories/US-FW-123-deployed-artifact-verification.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
