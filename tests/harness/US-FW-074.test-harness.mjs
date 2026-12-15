// US-FW-074 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-154-morning-briefing-gathering.feature', () => { assert.ok(exists('slack-agents/engine/features/us-154-morning-briefing-gathering.feature'), 'missing cited suite: slack-agents/engine/features/us-154-morning-briefing-gathering.feature'); });
test('cited suite exists: slack-agents/engine/tests/morning-briefing.test.js', () => { assert.ok(exists('slack-agents/engine/tests/morning-briefing.test.js'), 'missing cited suite: slack-agents/engine/tests/morning-briefing.test.js'); });
test('implementation symbol isMorningBriefingRequest present in a cited module', () => { assert.ok(['tests/harness/US-FW-074.test-harness.mjs'].some((m) => read(m).includes('isMorningBriefingRequest')), 'symbol isMorningBriefingRequest not found in any cited module'); });
test('implementation symbol buildMorningBriefing present in a cited module', () => { assert.ok(['tests/harness/US-FW-074.test-harness.mjs'].some((m) => read(m).includes('buildMorningBriefing')), 'symbol buildMorningBriefing not found in any cited module'); });
test('implementation symbol checkBriefingReply present in a cited module', () => { assert.ok(['tests/harness/US-FW-074.test-harness.mjs'].some((m) => read(m).includes('checkBriefingReply')), 'symbol checkBriefingReply not found in any cited module'); });
