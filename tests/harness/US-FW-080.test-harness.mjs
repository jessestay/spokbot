// US-FW-080 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-160-step-payload-budget.feature', () => { assert.ok(exists('slack-agents/engine/features/us-160-step-payload-budget.feature'), 'missing cited suite: slack-agents/engine/features/us-160-step-payload-budget.feature'); });
test('cited suite exists: slack-agents/engine/tests/step-payload-budget.test.js', () => { assert.ok(exists('slack-agents/engine/tests/step-payload-budget.test.js'), 'missing cited suite: slack-agents/engine/tests/step-payload-budget.test.js'); });
test('cited module exists: slack-agents/utils/stepPayloadBudget.js', () => { assert.ok(exists('slack-agents/utils/stepPayloadBudget.js'), 'missing cited module: slack-agents/utils/stepPayloadBudget.js'); });
test('implementation symbol estimateStepPayloadTokens present in a cited module', () => { assert.ok(['tests/harness/US-FW-080.test-harness.mjs', 'slack-agents/utils/stepPayloadBudget.js'].some((m) => read(m).includes('estimateStepPayloadTokens')), 'symbol estimateStepPayloadTokens not found in any cited module'); });
test('implementation symbol compactStepPayload present in a cited module', () => { assert.ok(['tests/harness/US-FW-080.test-harness.mjs', 'slack-agents/utils/stepPayloadBudget.js'].some((m) => read(m).includes('compactStepPayload')), 'symbol compactStepPayload not found in any cited module'); });
test('implementation symbol emptyStreakDecision present in a cited module', () => { assert.ok(['tests/harness/US-FW-080.test-harness.mjs', 'slack-agents/utils/stepPayloadBudget.js'].some((m) => read(m).includes('emptyStreakDecision')), 'symbol emptyStreakDecision not found in any cited module'); });
test('implementation symbol buildStepFailure present in a cited module', () => { assert.ok(['tests/harness/US-FW-080.test-harness.mjs', 'slack-agents/utils/stepPayloadBudget.js'].some((m) => read(m).includes('buildStepFailure')), 'symbol buildStepFailure not found in any cited module'); });
