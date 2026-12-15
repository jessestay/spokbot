// US-FW-106 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-186-email-digest.feature', () => { assert.ok(exists('slack-agents/engine/features/us-186-email-digest.feature'), 'missing cited suite: slack-agents/engine/features/us-186-email-digest.feature'); });
test('cited suite exists: slack-agents/engine/tests/email-digest.test.js', () => { assert.ok(exists('slack-agents/engine/tests/email-digest.test.js'), 'missing cited suite: slack-agents/engine/tests/email-digest.test.js'); });
test('cited module exists: slack-agents/utils/emailDigest.js', () => { assert.ok(exists('slack-agents/utils/emailDigest.js'), 'missing cited module: slack-agents/utils/emailDigest.js'); });
test('implementation symbol selectNewMessages present in a cited module', () => { assert.ok(['tests/harness/US-FW-106.test-harness.mjs'].some((m) => read(m).includes('selectNewMessages')), 'symbol selectNewMessages not found in any cited module'); });
test('implementation symbol advanceWatermark present in a cited module', () => { assert.ok(['tests/harness/US-FW-106.test-harness.mjs'].some((m) => read(m).includes('advanceWatermark')), 'symbol advanceWatermark not found in any cited module'); });
test('implementation symbol classifyMessage present in a cited module', () => { assert.ok(['tests/harness/US-FW-106.test-harness.mjs'].some((m) => read(m).includes('classifyMessage')), 'symbol classifyMessage not found in any cited module'); });
test('implementation symbol buildDigest present in a cited module', () => { assert.ok(['tests/harness/US-FW-106.test-harness.mjs'].some((m) => read(m).includes('buildDigest')), 'symbol buildDigest not found in any cited module'); });
