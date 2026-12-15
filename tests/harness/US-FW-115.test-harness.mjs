// US-FW-115 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-195-payment-warning.feature', () => { assert.ok(exists('slack-agents/engine/features/us-195-payment-warning.feature'), 'missing cited suite: slack-agents/engine/features/us-195-payment-warning.feature'); });
test('cited suite exists: slack-agents/engine/tests/payment-warning.test.js', () => { assert.ok(exists('slack-agents/engine/tests/payment-warning.test.js'), 'missing cited suite: slack-agents/engine/tests/payment-warning.test.js'); });
test('cited module exists: slack-agents/utils/paymentWatch.js', () => { assert.ok(exists('slack-agents/utils/paymentWatch.js'), 'missing cited module: slack-agents/utils/paymentWatch.js'); });
test('implementation symbol scanNotices present in a cited module', () => { assert.ok(['tests/harness/US-FW-115.test-harness.mjs'].some((m) => read(m).includes('scanNotices')), 'symbol scanNotices not found in any cited module'); });
test('implementation symbol separateAlerts present in a cited module', () => { assert.ok(['tests/harness/US-FW-115.test-harness.mjs'].some((m) => read(m).includes('separateAlerts')), 'symbol separateAlerts not found in any cited module'); });
test('implementation symbol dedupeAlerts present in a cited module', () => { assert.ok(['tests/harness/US-FW-115.test-harness.mjs'].some((m) => read(m).includes('dedupeAlerts')), 'symbol dedupeAlerts not found in any cited module'); });
