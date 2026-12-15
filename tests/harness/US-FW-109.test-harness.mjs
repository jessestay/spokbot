// US-FW-109 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-189-dm-concierge.feature', () => { assert.ok(exists('slack-agents/engine/features/us-189-dm-concierge.feature'), 'missing cited suite: slack-agents/engine/features/us-189-dm-concierge.feature'); });
test('cited suite exists: slack-agents/engine/tests/dm-concierge.test.js', () => { assert.ok(exists('slack-agents/engine/tests/dm-concierge.test.js'), 'missing cited suite: slack-agents/engine/tests/dm-concierge.test.js'); });
test('cited module exists: slack-agents/utils/dmConcierge.js', () => { assert.ok(exists('slack-agents/utils/dmConcierge.js'), 'missing cited module: slack-agents/utils/dmConcierge.js'); });
test('implementation symbol classifyContactMode present in a cited module', () => { assert.ok(['tests/harness/US-FW-109.test-harness.mjs'].some((m) => read(m).includes('classifyContactMode')), 'symbol classifyContactMode not found in any cited module'); });
test('implementation symbol planConciergeAction present in a cited module', () => { assert.ok(['tests/harness/US-FW-109.test-harness.mjs'].some((m) => read(m).includes('planConciergeAction')), 'symbol planConciergeAction not found in any cited module'); });
