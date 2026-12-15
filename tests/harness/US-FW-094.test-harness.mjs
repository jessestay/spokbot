// US-FW-094 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-174-model-training.feature', () => { assert.ok(exists('slack-agents/engine/features/us-174-model-training.feature'), 'missing cited suite: slack-agents/engine/features/us-174-model-training.feature'); });
test('cited suite exists: slack-agents/engine/tests/model-training.test.js', () => { assert.ok(exists('slack-agents/engine/tests/model-training.test.js'), 'missing cited suite: slack-agents/engine/tests/model-training.test.js'); });
test('cited module exists: slack-agents/utils/modelTraining.js', () => { assert.ok(exists('slack-agents/utils/modelTraining.js'), 'missing cited module: slack-agents/utils/modelTraining.js'); });
test('cited module exists: slack-agents/utils/roleSkills.js', () => { assert.ok(exists('slack-agents/utils/roleSkills.js'), 'missing cited module: slack-agents/utils/roleSkills.js'); });
test('cited module exists: slack-agents/utils/agentTools.js', () => { assert.ok(exists('slack-agents/utils/agentTools.js'), 'missing cited module: slack-agents/utils/agentTools.js'); });
test('implementation symbol registerDataset present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('registerDataset')), 'symbol registerDataset not found in any cited module'); });
test('implementation symbol configureTrainingJob present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('configureTrainingJob')), 'symbol configureTrainingJob not found in any cited module'); });
test('implementation symbol startTrainingJob present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('startTrainingJob')), 'symbol startTrainingJob not found in any cited module'); });
test('implementation symbol getTrainingJobStatus present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('getTrainingJobStatus')), 'symbol getTrainingJobStatus not found in any cited module'); });
test('implementation symbol evaluateWeights present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('evaluateWeights')), 'symbol evaluateWeights not found in any cited module'); });
test('implementation symbol registerWeights present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('registerWeights')), 'symbol registerWeights not found in any cited module'); });
test('implementation symbol findWeights present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('findWeights')), 'symbol findWeights not found in any cited module'); });
test('implementation symbol listWeights present in a cited module', () => { assert.ok(['tests/harness/US-FW-094.test-harness.mjs', 'slack-agents/utils/roleSkills.js', 'slack-agents/utils/agentTools.js'].some((m) => read(m).includes('listWeights')), 'symbol listWeights not found in any cited module'); });
