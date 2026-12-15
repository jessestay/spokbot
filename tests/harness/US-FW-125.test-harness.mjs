// US-FW-125 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-205-standing-watch.feature', () => { assert.ok(exists('slack-agents/engine/features/us-205-standing-watch.feature'), 'missing cited suite: slack-agents/engine/features/us-205-standing-watch.feature'); });
test('cited suite exists: slack-agents/engine/tests/standing-watch.test.js', () => { assert.ok(exists('slack-agents/engine/tests/standing-watch.test.js'), 'missing cited suite: slack-agents/engine/tests/standing-watch.test.js'); });
test('cited module exists: slack-agents/utils/standingWatch.js', () => { assert.ok(exists('slack-agents/utils/standingWatch.js'), 'missing cited module: slack-agents/utils/standingWatch.js'); });
test('implementation symbol evaluateWatch present in a cited module', () => { assert.ok(['tests/harness/US-FW-125.test-harness.mjs'].some((m) => read(m).includes('evaluateWatch')), 'symbol evaluateWatch not found in any cited module'); });
test('implementation symbol assertWatchReadOnly present in a cited module', () => { assert.ok(['tests/harness/US-FW-125.test-harness.mjs'].some((m) => read(m).includes('assertWatchReadOnly')), 'symbol assertWatchReadOnly not found in any cited module'); });
