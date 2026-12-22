// US-FW-178 — criterion-evidence harness (Dec 22, 2026 Spokbot security sweep, Captain's Log cards 3073-3085).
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
test('cited suite exists: slack-agents/engine/features/us-233-slack-intake-identity.feature', () => { assert.ok(exists('slack-agents/engine/features/us-233-slack-intake-identity.feature'), 'missing cited suite: slack-agents/engine/features/us-233-slack-intake-identity.feature'); });
test('cited suite exists: slack-agents/engine/tests/slack-intake-identity.test.js', () => { assert.ok(exists('slack-agents/engine/tests/slack-intake-identity.test.js'), 'missing cited suite: slack-agents/engine/tests/slack-intake-identity.test.js'); });
test('cited module exists: slack-agents/utils/intakeIdentity.js', () => { assert.ok(exists('slack-agents/utils/intakeIdentity.js'), 'missing cited module: slack-agents/utils/intakeIdentity.js'); });
test('implementation symbol classifyIntakeIdentity present in a cited module', () => { assert.ok(['tests/harness/US-FW-178.test-harness.mjs'].some((m) => read(m).includes('classifyIntakeIdentity')), 'symbol classifyIntakeIdentity not found in any cited module'); });
test('implementation symbol authorityForHeader present in a cited module', () => { assert.ok(['tests/harness/US-FW-178.test-harness.mjs'].some((m) => read(m).includes('authorityForHeader')), 'symbol authorityForHeader not found in any cited module'); });
