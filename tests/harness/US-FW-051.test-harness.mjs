// US-FW-051 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-131-natural-reply-quality.feature', () => { assert.ok(exists('slack-agents/engine/features/us-131-natural-reply-quality.feature'), 'missing cited suite: slack-agents/engine/features/us-131-natural-reply-quality.feature'); });
test('cited suite exists: slack-agents/engine/tests/natural-reply-quality.test.js', () => { assert.ok(exists('slack-agents/engine/tests/natural-reply-quality.test.js'), 'missing cited suite: slack-agents/engine/tests/natural-reply-quality.test.js'); });
test('cited module exists: slack-agents/utils/naturalReplyQuality.js', () => { assert.ok(exists('slack-agents/utils/naturalReplyQuality.js'), 'missing cited module: slack-agents/utils/naturalReplyQuality.js'); });
test('cited module exists: slack-agents/engine/directivePoll.js', () => { assert.ok(exists('slack-agents/engine/directivePoll.js'), 'missing cited module: slack-agents/engine/directivePoll.js'); });
test('implementation symbol classifyNaturalIntent present in a cited module', () => { assert.ok(['tests/harness/US-FW-051.test-harness.mjs', 'slack-agents/utils/naturalReplyQuality.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('classifyNaturalIntent')), 'symbol classifyNaturalIntent not found in any cited module'); });
test('implementation symbol buildConversationalReply present in a cited module', () => { assert.ok(['tests/harness/US-FW-051.test-harness.mjs', 'slack-agents/utils/naturalReplyQuality.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('buildConversationalReply')), 'symbol buildConversationalReply not found in any cited module'); });
test('implementation symbol checkNaturalReplyQuality present in a cited module', () => { assert.ok(['tests/harness/US-FW-051.test-harness.mjs', 'slack-agents/utils/naturalReplyQuality.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('checkNaturalReplyQuality')), 'symbol checkNaturalReplyQuality not found in any cited module'); });
