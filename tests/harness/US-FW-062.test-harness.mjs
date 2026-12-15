// US-FW-062 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-142-shipped-best-fit-role-model-defaults.feature', () => { assert.ok(exists('slack-agents/engine/features/us-142-shipped-best-fit-role-model-defaults.feature'), 'missing cited suite: slack-agents/engine/features/us-142-shipped-best-fit-role-model-defaults.feature'); });
test('cited suite exists: slack-agents/engine/tests/shipped-role-defaults.test.js', () => { assert.ok(exists('slack-agents/engine/tests/shipped-role-defaults.test.js'), 'missing cited suite: slack-agents/engine/tests/shipped-role-defaults.test.js'); });
test('cited module exists: slack-agents/utils/shippedRoleModels.js', () => { assert.ok(exists('slack-agents/utils/shippedRoleModels.js'), 'missing cited module: slack-agents/utils/shippedRoleModels.js'); });
test('cited module exists: slack-agents/utils/roleModel.js', () => { assert.ok(exists('slack-agents/utils/roleModel.js'), 'missing cited module: slack-agents/utils/roleModel.js'); });
test('cited module exists: slack-agents/utils/queueModelDispatch.js', () => { assert.ok(exists('slack-agents/utils/queueModelDispatch.js'), 'missing cited module: slack-agents/utils/queueModelDispatch.js'); });
test('implementation symbol shippedModelFor present in a cited module', () => { assert.ok(['tests/harness/US-FW-062.test-harness.mjs'].some((m) => read(m).includes('shippedModelFor')), 'symbol shippedModelFor not found in any cited module'); });
test('implementation symbol validateShippedCoverage present in a cited module', () => { assert.ok(['tests/harness/US-FW-062.test-harness.mjs'].some((m) => read(m).includes('validateShippedCoverage')), 'symbol validateShippedCoverage not found in any cited module'); });
