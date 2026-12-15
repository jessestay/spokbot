// US-FW-102 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
// Generated from this story's own citations: every check names a file or
// symbol the story itself pins. A failing check is RED by design — the
// cited evidence does not exist in the tree yet. Never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
test('cited suite exists: slack-agents/engine/features/us-182-decomposition-leg-contract.feature', () => { assert.ok(exists('slack-agents/engine/features/us-182-decomposition-leg-contract.feature'), 'missing cited suite: slack-agents/engine/features/us-182-decomposition-leg-contract.feature'); });
test('cited suite exists: slack-agents/engine/tests/decomposition-leg-contract.test.js', () => { assert.ok(exists('slack-agents/engine/tests/decomposition-leg-contract.test.js'), 'missing cited suite: slack-agents/engine/tests/decomposition-leg-contract.test.js'); });
test('cited module exists: slack-agents/utils/decompositionLegContract.js', () => { assert.ok(exists('slack-agents/utils/decompositionLegContract.js'), 'missing cited module: slack-agents/utils/decompositionLegContract.js'); });
test('cited module exists: slack-agents/utils/taskDecomposition.js', () => { assert.ok(exists('slack-agents/utils/taskDecomposition.js'), 'missing cited module: slack-agents/utils/taskDecomposition.js'); });
test('cited module exists: slack-agents/utils/toolBudget.js', () => { assert.ok(exists('slack-agents/utils/toolBudget.js'), 'missing cited module: slack-agents/utils/toolBudget.js'); });
test('cited module exists: slack-agents/engine/runContext.js', () => { assert.ok(exists('slack-agents/engine/runContext.js'), 'missing cited module: slack-agents/engine/runContext.js'); });
test('cited module exists: slack-agents/utils/checkpointResumeGuard.js', () => { assert.ok(exists('slack-agents/utils/checkpointResumeGuard.js'), 'missing cited module: slack-agents/utils/checkpointResumeGuard.js'); });
test('implementation symbol buildLegTaskText present in a cited module', () => { assert.ok(['tests/harness/US-FW-102.test-harness.mjs', 'slack-agents/utils/decompositionLegContract.js', 'slack-agents/utils/taskDecomposition.js', 'slack-agents/utils/toolBudget.js', 'slack-agents/engine/runContext.js', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('buildLegTaskText')), 'symbol buildLegTaskText not found in any cited module'); });
test('implementation symbol artifactPathForLeg present in a cited module', () => { assert.ok(['tests/harness/US-FW-102.test-harness.mjs', 'slack-agents/utils/decompositionLegContract.js', 'slack-agents/utils/taskDecomposition.js', 'slack-agents/utils/toolBudget.js', 'slack-agents/engine/runContext.js', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('artifactPathForLeg')), 'symbol artifactPathForLeg not found in any cited module'); });
test('implementation symbol legHasToolBackedStep present in a cited module', () => { assert.ok(['tests/harness/US-FW-102.test-harness.mjs', 'slack-agents/utils/decompositionLegContract.js', 'slack-agents/utils/taskDecomposition.js', 'slack-agents/utils/toolBudget.js', 'slack-agents/engine/runContext.js', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('legHasToolBackedStep')), 'symbol legHasToolBackedStep not found in any cited module'); });
test('implementation symbol classifyLegEvidenceRequired present in a cited module', () => { assert.ok(['tests/harness/US-FW-102.test-harness.mjs', 'slack-agents/utils/decompositionLegContract.js', 'slack-agents/utils/taskDecomposition.js', 'slack-agents/utils/toolBudget.js', 'slack-agents/engine/runContext.js', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('classifyLegEvidenceRequired')), 'symbol classifyLegEvidenceRequired not found in any cited module'); });
test('implementation symbol assessLegCheckpointResume present in a cited module', () => { assert.ok(['tests/harness/US-FW-102.test-harness.mjs', 'slack-agents/utils/decompositionLegContract.js', 'slack-agents/utils/taskDecomposition.js', 'slack-agents/utils/toolBudget.js', 'slack-agents/engine/runContext.js', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('assessLegCheckpointResume')), 'symbol assessLegCheckpointResume not found in any cited module'); });
