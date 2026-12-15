# US-FW-043 — Output-verbosity experiment flag for directive turns

**Story:** As the operator of a Spokbot instance, I want a
staging-only experiment flag that tightens a directive turn's
conciseness instruction and caps its generation tokens, so that I
can measure — on the real battery shape, against the Phase 3
baseline — whether output discipline buys back directive
latency now that generation, not prompt evaluation, is the
measured bottleneck; defaults stay exactly as they are until
the data says otherwise.

**Difficulty:** 1 point.

**Acceptance criteria:**

1. Given the flag off (`MACF_DIRECTIVE_CONCISE` unset), When
   the native context is assembled, Then it carries no concise
   addendum (it differs from the pre-Phase-4 context only by
   US-FW-042's always-on file-search discipline sentence) and
   the token clamp is the identity function.
2. Given the flag on, When a directive turn is assembled, Then
   the context gains the concise addendum (no prose on
   tool-call turns; a short final reply) and
   `clampDirectiveMaxTokens` caps the caller's maxTokens at
   `MACF_DIRECTIVE_CONCISE_MAX_TOKENS` (default 500), never
   raising a smaller caller value.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-043.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-043.test-harness.mjs`.

`slack-agents/engine/tests/directive-concise.test.js`
(jest) — pins the flag contract for
`slack-agents/utils/anthropic.js`:

- flag off (`MACF_DIRECTIVE_CONCISE` unset): the assembled
  native context carries no concise addendum (it differs from
  the pre-Phase-4 context only by US-FW-042's always-on
  file-search discipline sentence), and the token clamp is the
  identity function;
- flag on: the context gains the concise addendum (no prose on
  tool-call turns; a short final reply), and
  `clampDirectiveMaxTokens` caps the caller's maxTokens at
  `MACF_DIRECTIVE_CONCISE_MAX_TOKENS` (default 500) — never
  raising a smaller caller value.

**Background:** Phase 4 of the soak fix plan (2026-11-21).
Phase 3 slice 1 measured the shaped directive turn under the
staging CPU cap: prompt eval 9.09 tok/s but decode only
~2.24 tok/s, and battery A's first round generated 1,041
tokens before/while calling tools. Payload discipline
(US-FW-038) solved the input side; the output side is now the
latency driver. This story builds only the experiment
apparatus — flag, instruction, cap, tests — and the Phase 4
run measures a battery-C-shaped turn with it on against the
~21-minute Phase 3 baseline. No default changes without that
data.

## Tracking

- GitHub: `stories/US-FW-043-directive-concise-experiment.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
