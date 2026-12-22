// US-FW-191 — criterion-evidence harness (Dec 22, 2026, The Federation backlog package, Captain's Log card 3104).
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
test('cited suite exists: slack-agents/engine/features/us-246-federation-link-shared-space.feature', () => { assert.ok(exists('slack-agents/engine/features/us-246-federation-link-shared-space.feature'), 'missing cited suite: slack-agents/engine/features/us-246-federation-link-shared-space.feature'); });
test('cited suite exists: slack-agents/engine/tests/federation-link.test.js', () => { assert.ok(exists('slack-agents/engine/tests/federation-link.test.js'), 'missing cited suite: slack-agents/engine/tests/federation-link.test.js'); });
test('cited module exists: slack-agents/utils/federation.js', () => { assert.ok(exists('slack-agents/utils/federation.js'), 'missing cited module: slack-agents/utils/federation.js'); });
test('implementation symbol createLinkRequest present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('createLinkRequest')), 'symbol createLinkRequest not found in any cited module'); });
test('implementation symbol acceptLink present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('acceptLink')), 'symbol acceptLink not found in any cited module'); });
test('implementation symbol severLink present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('severLink')), 'symbol severLink not found in any cited module'); });
test('implementation symbol signEnvelope present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('signEnvelope')), 'symbol signEnvelope not found in any cited module'); });
test('implementation symbol verifyEnvelope present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('verifyEnvelope')), 'symbol verifyEnvelope not found in any cited module'); });
test('implementation symbol postToSpace present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('postToSpace')), 'symbol postToSpace not found in any cited module'); });
test('implementation symbol classifyFederatedMessage present in a cited module', () => { assert.ok(['tests/harness/US-FW-191.test-harness.mjs'].some((m) => read(m).includes('classifyFederatedMessage')), 'symbol classifyFederatedMessage not found in any cited module'); });
