# US-FW-094 — A role builds its own weights: train on data its user gives it, when asked

**Story:** As a Spokbot role, I want to build my own weights and
models — registering a dataset my user gives me with its provenance,
configuring and running a training job inside a stated resource
budget, evaluating the resulting weights before calling them done,
and registering the finished weights as a named artifact with their
full provenance — so that when my user asks me to learn from data
they provide, I produce a model that is checkable, reusable by any
role, and traceable to exactly the data and settings that made it,
instead of depending entirely on models someone else trained.

**Difficulty:** 13 points.

**Tests:** `slack-agents/engine/features/us-174-model-training.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-094.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-094.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/model-training.test.js` (jest) —
written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands. The contract the tests pin:

- The engine module is `slack-agents/utils/modelTraining.js`, shaped
  after `utils/roleSkills.js` (named errors collected or thrown as a
  `TrainingError` with a `.kind`, nothing silently skipped or
  silently succeeding). Its surface:
  - `registerDataset({ roleId, name, sourcePath, provenance, storeDir })`
    → a dataset record `{ id, name, roleId, sourcePath, format,
    sizeBytes, provenance: { providedBy, source, note },
    registeredAt }`. The record is measured from the source itself
    (size from the filesystem; format from the path/shape), never
    from the caller's say-so. Refusals are named: `missing-name`,
    `missing-source-path`, `source-not-found`, `missing-provenance`
    (no `providedBy` or no `source`), `duplicate-dataset`.
  - `configureTrainingJob({ roleId, datasetId, baseModel, method,
    params, budget, storeDir })` → a job record in status
    `configured`. `method` is one of `lora`, `full-fine-tune`,
    `merge`. `budget` is required and carries `maxMinutes` (the
    GPU/wall-clock budget the job may consume). Refusals are named:
    `dataset-not-found`, `missing-base-model`, `unsupported-method`,
    `missing-budget`.
  - `startTrainingJob({ jobId, ask, runner, storeDir })` — the gate
    this story exists for. `ask` is the explicit-ask record
    `{ by, text }` taken from the user's own request; without a
    non-empty ask the start is refused with `no-explicit-ask` and
    nothing runs, ever. The `runner` is injected (the module owns
    records, gating, budget, and status; the runner owns the actual
    compute, local-first — a desktop GPU runner, a local trainer
    process, or a future hosted runner all plug in behind the same
    seam). The runner receives `{ signal, reportProgress }`; the
    module aborts the signal when the budget is spent. The runner
    returns `{ weightsPath }`, which the job record carries. Job
    status moves `configured → running → completed | failed |
    stopped`, and every transition is persisted before it is
    reported. Starting a job that is not `configured` is refused
    with `job-not-startable`.
  - `getTrainingJobStatus({ jobId, storeDir })` → the job record:
    status, budget usage (`elapsedMinutes` against `maxMinutes`),
    progress notes, the recorded ask, and — on failure — the
    `failure` record. An unknown job is `job-not-found`.
  - `evaluateWeights({ jobId, cases, evaluator, storeDir })` —
    runs the job's check cases (`{ name, prompt, expect }`) through
    the injected `evaluator` and records an evaluation on the job:
    `{ status: 'passed' | 'failed', cases: [{ name, passed,
    detail }], evaluatedAt }`. The bar is every case passing; the
    results stay on the job record either way. A job that has not
    completed cannot be evaluated (`job-not-complete`).
  - `registerWeights({ jobId, name, storeDir })` → the artifact
    record. Refused unless the job is `completed`
    (`job-not-complete`), an evaluation exists
    (`evaluation-missing`), and that evaluation passed
    (`evaluation-failed`); a name already registered is refused
    with `duplicate-weights`. The artifact carries the full provenance
    chain: `{ name, path, jobId, roleId, baseModel, method, params,
    datasetId, datasetProvenance, evaluation, createdAt }` — the
    dataset's provenance is snapshotted into the artifact, not
    merely referenced, so the record survives even if the dataset
    record is later edited.
  - `findWeights({ name, storeDir })` / `listWeights({ storeDir })`
    — any role can find a registered artifact by name and read its
    provenance before loading it. An unknown name is a named
    `weights-not-found`, never another artifact.
- Records live in one store directory (default resolved under the
  engine state dir as `.state/model-training/`, overridable per call
  for tests and per deployment): `datasets.json`, `jobs.json`,
  `weights.json`. Weights files land under
  `<storeDir>/weights/<name>/`. The store is plain JSON on disk in
  the framework's receipt/audit spirit: a human can open it and
  check every claim the module makes.
- The tool surface a role calls lives in `utils/agentTools.js`,
  following the existing tool shape: `trainingDatasetRegister`,
  `trainingJobConfigure`, `trainingJobStart`, `trainingJobStatus`,
  `trainingWeightsEvaluate`, `trainingWeightsRegister`,
  `trainingWeightsFind`, `trainingWeightsList`. The `trainingJobStart`
  tool takes its ask record from the user's current directive — the
  tool layer never fabricates an ask, so a job cannot be started by
  a schedule, a retry, or another agent's prose.
- The skillset is a per-role skill named `model-training`, carried
  at `<role-home>/skills/model-training/SKILL.md` and loaded through
  the US-FW-092 loader (`utils/roleSkills.js`) exactly like any
  other role skill: the skill teaches the workflow (register →
  configure → ask → run → evaluate → register) and the discipline
  (never train unasked, never register unevaluated weights, always
  record provenance). A role without the skill simply does not
  offer training.

**Background:** Jesse's direction (Dec 9, 2026, 08:15 MST): "One
thing I want Spokbot to be able to do as a skillset and I want it to
have the tools to do is build its own weights and models and train
with data given to it when asked. Can you add that to the user
stories, acceptance criteria, and automated tests?"

The same morning's work is the living use case: the @cougars
generation stack was rebuilt free and local-first (community
checkpoints plus our own LoRA training for the fictional cast's
identity, trained on data we generated and curated ourselves),
precisely because depending on a paid hosted model's weights was
the failure mode. This story makes that pattern a first-class
framework capability for every role, in Spokbot's local-first
idiom: the user's own data, on the user's own hardware budget,
with provenance recorded the way the framework records receipts.

What exists today: roles load skills (US-FW-092), call tools
(`utils/agentTools.js`), and produce artifacts whose claims are
grounded against records (US-FW-089…093). No engine surface
registers a dataset, runs a training job, or registers weights.
This story adds the story layer only — story, BDD, TDD, RED as
authored. It does NOT implement the module, author the skill file,
wire any live agent, or touch the Gate 3 package path; the
implementation is a separate build once this layer verifies, under
the same staging discipline as US-FW-089…093. One scope line is
deliberate and load-bearing: training runs only on data the user
gives the role, and only when the user asks — the gate is an
acceptance criterion (AC1), not a convention.

**Acceptance criteria:**

1. Given a configured training job and no explicit ask from the
   user on record, When a start is attempted, Then the start is
   refused with the named error `no-explicit-ask`, the job stays
   `configured`, and no training runs.
2. Given a configured training job and an explicit ask recorded
   from the user's own request (who asked, and the ask's text),
   When the job is started, Then the job enters `running` with the
   ask recorded on the job record, and on completion its status is
   `completed`.
3. Given a dataset the user provides at a source path, When the
   role registers it with a name and provenance (who provided it
   and where it came from), Then a dataset record exists carrying
   the name, the registering role, the source path, the measured
   size, the format, the full provenance, and the registration
   time.
4. Given a dataset registration missing its name, its source path,
   or its provenance, or naming a source path that does not exist,
   When registration is attempted, Then it is refused with the
   named error for that defect (`missing-name`,
   `missing-source-path`, `missing-provenance`, `source-not-found`)
   and no dataset record is created.
5. Given a job configuration naming an unregistered dataset, an
   unsupported method, no base model, or no budget, When the job is
   configured, Then it is refused with the named error for that
   defect (`dataset-not-found`, `unsupported-method`,
   `missing-base-model`, `missing-budget`) and no job record is
   created.
6. Given a running job whose tracked time exceeds its configured
   budget, When the budget is spent, Then the job is stopped, its
   status reads `stopped` with a `budget-exceeded` failure record,
   and its weights cannot be registered.
7. Given a running job whose runner fails with an error, When the
   job's status is read, Then the status is `failed` with the
   runner's error recorded on the job — a failed job never reports
   as `completed` — and registering its weights is refused with
   `job-not-complete`.
8. Given any training job, When its status is asked for, Then the
   answer carries its status, its budget usage so far against the
   configured budget, its recorded ask, and its evaluation and
   failure records when they exist; and given an unknown job id,
   Then the answer is the named error `job-not-found`.
9. Given a completed job with no evaluation on record, When its
   weights are registered, Then registration is refused with
   `evaluation-missing` and no artifact is created.
10. Given a completed job whose evaluation ran and failed (one or
    more check cases did not pass), When its weights are
    registered, Then registration is refused with
    `evaluation-failed`, and the evaluation results — every case
    and its outcome — remain on the job record.
11. Given a completed job with a passing evaluation, When its
    weights are registered under a name, Then a weights artifact
    exists carrying the name, the weights path, the base model,
    the method and parameters, the dataset id with its provenance
    snapshotted in, the evaluation results, the producing role, and
    the registration time.
12. Given a registered weights artifact, When any role looks it up
    by name, Then the artifact record is returned with its full
    provenance; and given a name that was never registered, Then
    the lookup returns the named error `weights-not-found`, never
    a different artifact.
13. Given a role carrying a `model-training` skill at
    `<role-home>/skills/model-training/SKILL.md` with valid
    frontmatter, When the role's skills are loaded through the
    per-role skills loader, Then the `model-training` skill loads
    with zero errors, like any other role skill.

## Tracking

- GitHub: `stories/US-FW-094-roles-train-their-own-models.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
