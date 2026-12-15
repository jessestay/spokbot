// US-FW-030 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/tests/dm.test.js', () => { assert.ok(exists('slack-agents/tests/dm.test.js'), 'missing cited suite: slack-agents/tests/dm.test.js'); });
test('cited suite exists: slack-agents/tests/slackToken.test.js', () => { assert.ok(exists('slack-agents/tests/slackToken.test.js'), 'missing cited suite: slack-agents/tests/slackToken.test.js'); });
test('cited suite exists: slack-agents/engine/publisher.test.js', () => { assert.ok(exists('slack-agents/engine/publisher.test.js'), 'missing cited suite: slack-agents/engine/publisher.test.js'); });
