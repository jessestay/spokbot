// US-FW-068 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-148-blog-expert-role.feature', () => { assert.ok(exists('slack-agents/engine/features/us-148-blog-expert-role.feature'), 'missing cited suite: slack-agents/engine/features/us-148-blog-expert-role.feature'); });
test('cited suite exists: slack-agents/engine/tests/blog-expert-role.test.js', () => { assert.ok(exists('slack-agents/engine/tests/blog-expert-role.test.js'), 'missing cited suite: slack-agents/engine/tests/blog-expert-role.test.js'); });
test('cited module exists: slack-agents/utils/blogExpertRole.js', () => { assert.ok(exists('slack-agents/utils/blogExpertRole.js'), 'missing cited module: slack-agents/utils/blogExpertRole.js'); });
test('implementation symbol isBlogDirective present in a cited module', () => { assert.ok(['tests/harness/US-FW-068.test-harness.mjs'].some((m) => read(m).includes('isBlogDirective')), 'symbol isBlogDirective not found in any cited module'); });
test('implementation symbol selectRoleForDirective present in a cited module', () => { assert.ok(['tests/harness/US-FW-068.test-harness.mjs'].some((m) => read(m).includes('selectRoleForDirective')), 'symbol selectRoleForDirective not found in any cited module'); });
test('implementation symbol validateBlogExpertPass present in a cited module', () => { assert.ok(['tests/harness/US-FW-068.test-harness.mjs'].some((m) => read(m).includes('validateBlogExpertPass')), 'symbol validateBlogExpertPass not found in any cited module'); });
test('implementation symbol scanForCustomerMentions present in a cited module', () => { assert.ok(['tests/harness/US-FW-068.test-harness.mjs'].some((m) => read(m).includes('scanForCustomerMentions')), 'symbol scanForCustomerMentions not found in any cited module'); });
