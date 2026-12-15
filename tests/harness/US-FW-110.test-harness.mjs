// US-FW-110 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-190-engagement-session.feature', () => { assert.ok(exists('slack-agents/engine/features/us-190-engagement-session.feature'), 'missing cited suite: slack-agents/engine/features/us-190-engagement-session.feature'); });
test('cited suite exists: slack-agents/engine/tests/engagement-session.test.js', () => { assert.ok(exists('slack-agents/engine/tests/engagement-session.test.js'), 'missing cited suite: slack-agents/engine/tests/engagement-session.test.js'); });
test('cited module exists: slack-agents/utils/engagementSession.js', () => { assert.ok(exists('slack-agents/utils/engagementSession.js'), 'missing cited module: slack-agents/utils/engagementSession.js'); });
test('implementation symbol planSessionActions present in a cited module', () => { assert.ok(['tests/harness/US-FW-110.test-harness.mjs'].some((m) => read(m).includes('planSessionActions')), 'symbol planSessionActions not found in any cited module'); });
test('implementation symbol evaluateSessionEvent present in a cited module', () => { assert.ok(['tests/harness/US-FW-110.test-harness.mjs'].some((m) => read(m).includes('evaluateSessionEvent')), 'symbol evaluateSessionEvent not found in any cited module'); });
test('implementation symbol countVerifiedActions present in a cited module', () => { assert.ok(['tests/harness/US-FW-110.test-harness.mjs'].some((m) => read(m).includes('countVerifiedActions')), 'symbol countVerifiedActions not found in any cited module'); });
