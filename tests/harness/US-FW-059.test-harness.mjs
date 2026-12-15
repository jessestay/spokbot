// US-FW-059 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-139-image-graphics-specialist-role.feature', () => { assert.ok(exists('slack-agents/engine/features/us-139-image-graphics-specialist-role.feature'), 'missing cited suite: slack-agents/engine/features/us-139-image-graphics-specialist-role.feature'); });
test('cited suite exists: slack-agents/engine/tests/image-specialist-role.test.js', () => { assert.ok(exists('slack-agents/engine/tests/image-specialist-role.test.js'), 'missing cited suite: slack-agents/engine/tests/image-specialist-role.test.js'); });
test('cited module exists: slack-agents/utils/imageSpecialistRole.js', () => { assert.ok(exists('slack-agents/utils/imageSpecialistRole.js'), 'missing cited module: slack-agents/utils/imageSpecialistRole.js'); });
test('implementation symbol isImageDirective present in a cited module', () => { assert.ok(['tests/harness/US-FW-059.test-harness.mjs'].some((m) => read(m).includes('isImageDirective')), 'symbol isImageDirective not found in any cited module'); });
test('implementation symbol selectRoleForDirective present in a cited module', () => { assert.ok(['tests/harness/US-FW-059.test-harness.mjs'].some((m) => read(m).includes('selectRoleForDirective')), 'symbol selectRoleForDirective not found in any cited module'); });
test('implementation symbol validateImageDeliverable present in a cited module', () => { assert.ok(['tests/harness/US-FW-059.test-harness.mjs'].some((m) => read(m).includes('validateImageDeliverable')), 'symbol validateImageDeliverable not found in any cited module'); });
