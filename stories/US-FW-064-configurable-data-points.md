# US-FW-064 — An operator can add tracked data points in configuration, with unmeasurable sources reported as named gaps

**Story:** As an operator running a Spokbot crew, I want to define new data points for the crew's tracking in configuration — each with a name, a source type, a collection route, and the series it feeds — so that the crew's reporting can grow to cover a new funnel, product, or platform by editing configuration alone, and any source that cannot be measured shows up as a named gap instead of a silent zero.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-144-configurable-data-points.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-064.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-064.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/configurable-data-points.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/dataPointRegistry.js`
lands and the crew's reporting path consults it. The contract
the tests pin:

- `validateDataPointDefinition(def)` returns `{ ok, errors }`:
  a definition requires `id`, `name`, `sourceType` (one of
  `connector`, `api`, `database`, `file`, `manual`), `route`
  (how the value is collected), and `series` (the reporting
  series it feeds); every missing or invalid field is named
  in `errors` — an invalid definition is never silently
  accepted or silently dropped;
- a definition may declare `instrumentable: false` with a
  `gapReason`: a source the platform cannot expose (the
  canonical case: an API that returns sales but no views).
  Such a point is a standing named gap in every report;
- `resolveDataPoints(config)` answers, from configuration
  alone, which data points are tracked, returning
  `{ points, rejected }` — the valid definitions, plus every
  rejected definition with its validation errors. The
  resolution is computed from the configuration as it
  stands when the report is built, so a saved configuration
  change governs the NEXT report with no restart and no
  code change (the US-FW-053 configuration-as-single-source-
  of-truth doctrine, applied to tracking);
- `buildTrackingReport({ config, readings })` returns
  `{ points, gaps, text }`: each configured point appears
  either as a measured entry carrying its value, reading
  timestamp, source route, and series, or as a gap entry
  naming the point and the reason (source unreachable,
  reading in error, or not instrumentable). A reading whose
  value is genuinely 0 is a measured zero — a missing or
  failed reading is never rendered as 0;
- `buildChainView({ config, readings, chain })` returns
  `{ stages, text }`: the configured points named by the
  chain, in chain order, each stage measured or a named
  gap — the lifecycle-chain view (attention → signup →
  email engagement → checkout → purchase) an operator
  assembles from configured points;
- a missing configuration is a caller error (TypeError),
  never a silently empty report; an empty configuration
  yields an honest empty report whose text states that no
  data points are configured.

**Background:** Jesse's direction, 2026-11-30: "in spokbot
you should be able to configure adding all these data
points, eventually." The "these data points" are the
full-lifecycle tracking built by hand the same day for
Jesse's own operation (spec:
the income-growth goal's `lifecycle-tracking-spec.md` (operator workspace, `goals/income-growth-engine-run-by-muse/files/`)):
one chain per product — attention → visit → signup →
email engagement → product view → cart → checkout →
purchase — across the website, Payhip, Gumroad,
FluentCRM, every social surface, the Utah Jobs sponsor
funnel, and the @cougars booking funnel, with a daily
snapshot spine and per-series history appends to the
Bridge. Every element of that system is hand-wired today:
adding one data point means editing a monitor, a snapshot
job, and a history append by hand. Its honesty rule is
the design seed for this story: a link in a chain is
either MEASURED (named instrument, named route) or BLIND
(named as a gap, with the step that would close it) —
never a silent zero. The spec's named gaps are real:
Gumroad's API exposes sales but no views or analytics at
all, so product views are a permanent named gap, not a 0.
This story is the configuration layer that makes such a
tracking system definable inside Spokbot: the same
doctrine as US-FW-053 (configuration as the single source
of truth — there for which LLM a role runs on, here for
which data points the crew tracks), consumed the way
US-FW-057 consumes it for the build queue. Queued behind
the Gate 3 fix loop, with the per-role LLM line
(US-FW-053, US-FW-057…US-FW-062) and the memory-inspection
surface (US-FW-063); no implementation is part of this
filing.

**Acceptance criteria:**

1. Given a valid data point definition added to the configuration, When the next tracking report is built, Then the new point appears in the report, with no code change and no restart.
2. Given a data point definition missing a name, source type, collection route, or series, When the definition is validated, Then validation fails with an error naming each missing or invalid field, and the definition is not tracked.
3. Given a configured data point with a successful reading, When a tracking report is built, Then the point appears as a measured entry carrying its value, its reading timestamp, its source route, and the series it feeds.
4. Given a configured data point whose true reading is zero, When a tracking report is built, Then the point is reported as a measured zero, not as a gap.
5. Given a configured data point whose source is unreachable or whose reading is in error, When a tracking report is built, Then the point appears as a named gap carrying the reason, and no zero is fabricated for it.
6. Given a data point defined as not instrumentable, with a gap reason recorded in its definition, When any tracking report is built, Then the point appears as a standing named gap carrying that reason.
7. Given configured data points for a lifecycle chain (attention, signup, email engagement, checkout, purchase), When a chain view is built for that chain, Then the stages appear in chain order, each one either measured with its value or a named gap.
8. Given no configuration at all, When a tracking report is built, Then the call fails with a TypeError instead of returning a silently empty report.

## Tracking

- GitHub: `stories/US-FW-064-configurable-data-points.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
