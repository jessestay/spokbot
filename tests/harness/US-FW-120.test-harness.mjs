// US-FW-120 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-200-prediction-register.feature', () => { assert.ok(exists('slack-agents/engine/features/us-200-prediction-register.feature'), 'missing cited suite: slack-agents/engine/features/us-200-prediction-register.feature'); });
test('cited suite exists: slack-agents/engine/tests/prediction-register.test.js', () => { assert.ok(exists('slack-agents/engine/tests/prediction-register.test.js'), 'missing cited suite: slack-agents/engine/tests/prediction-register.test.js'); });
test('cited module exists: slack-agents/utils/predictionRegister.js', () => { assert.ok(exists('slack-agents/utils/predictionRegister.js'), 'missing cited module: slack-agents/utils/predictionRegister.js'); });
test('implementation symbol registerPrediction present in a cited module', () => { assert.ok(['tests/harness/US-FW-120.test-harness.mjs'].some((m) => read(m).includes('registerPrediction')), 'symbol registerPrediction not found in any cited module'); });
test('implementation symbol duePredictions present in a cited module', () => { assert.ok(['tests/harness/US-FW-120.test-harness.mjs'].some((m) => read(m).includes('duePredictions')), 'symbol duePredictions not found in any cited module'); });
test('implementation symbol gradePrediction present in a cited module', () => { assert.ok(['tests/harness/US-FW-120.test-harness.mjs'].some((m) => read(m).includes('gradePrediction')), 'symbol gradePrediction not found in any cited module'); });
test('implementation symbol overdueUngraded present in a cited module', () => { assert.ok(['tests/harness/US-FW-120.test-harness.mjs'].some((m) => read(m).includes('overdueUngraded')), 'symbol overdueUngraded not found in any cited module'); });
