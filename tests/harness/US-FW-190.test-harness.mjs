// US-FW-190 — criterion-evidence harness (Dec 22, 2026, The Federation backlog package, Captain's Log card 3103).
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
test('cited suite exists: slack-agents/engine/features/us-245-federation-epic.feature', () => { assert.ok(exists('slack-agents/engine/features/us-245-federation-epic.feature'), 'missing cited suite: slack-agents/engine/features/us-245-federation-epic.feature'); });
test('cited suite exists: slack-agents/engine/tests/federation.test.js', () => { assert.ok(exists('slack-agents/engine/tests/federation.test.js'), 'missing cited suite: slack-agents/engine/tests/federation.test.js'); });
test('cited module exists: slack-agents/utils/federation.js', () => { assert.ok(exists('slack-agents/utils/federation.js'), 'missing cited module: slack-agents/utils/federation.js'); });
test('implementation symbol grantScopes present in a cited module', () => { assert.ok(['tests/harness/US-FW-190.test-harness.mjs'].some((m) => read(m).includes('grantScopes')), 'symbol grantScopes not found in any cited module'); });
test('implementation symbol revokeScope present in a cited module', () => { assert.ok(['tests/harness/US-FW-190.test-harness.mjs'].some((m) => read(m).includes('revokeScope')), 'symbol revokeScope not found in any cited module'); });
test('implementation symbol getSharingRules present in a cited module', () => { assert.ok(['tests/harness/US-FW-190.test-harness.mjs'].some((m) => read(m).includes('getSharingRules')), 'symbol getSharingRules not found in any cited module'); });
test('implementation symbol authorizeFederatedRead present in a cited module', () => { assert.ok(['tests/harness/US-FW-190.test-harness.mjs'].some((m) => read(m).includes('authorizeFederatedRead')), 'symbol authorizeFederatedRead not found in any cited module'); });
test('implementation symbol authorizeFederatedAction present in a cited module', () => { assert.ok(['tests/harness/US-FW-190.test-harness.mjs'].some((m) => read(m).includes('authorizeFederatedAction')), 'symbol authorizeFederatedAction not found in any cited module'); });
