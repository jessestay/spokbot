// US-FW-037 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/tests/directive-lane.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-lane.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-lane.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-dead-letter-cap.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-dead-letter-cap.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-dead-letter-cap.test.js'); });
test('cited suite exists: slack-agents/engine/tests/autonomous-duties-suppression.test.js', () => { assert.ok(exists('slack-agents/engine/tests/autonomous-duties-suppression.test.js'), 'missing cited suite: slack-agents/engine/tests/autonomous-duties-suppression.test.js'); });
test('cited suite exists: slack-agents/engine/tests/anthropic-local-smart-gate.test.js', () => { assert.ok(exists('slack-agents/engine/tests/anthropic-local-smart-gate.test.js'), 'missing cited suite: slack-agents/engine/tests/anthropic-local-smart-gate.test.js'); });
test('cited module exists: slack-agents/engine/directiveLane.js', () => { assert.ok(exists('slack-agents/engine/directiveLane.js'), 'missing cited module: slack-agents/engine/directiveLane.js'); });
test('cited module exists: slack-agents/engine/directiveFinalize.js', () => { assert.ok(exists('slack-agents/engine/directiveFinalize.js'), 'missing cited module: slack-agents/engine/directiveFinalize.js'); });
test('cited module exists: slack-agents/utils/autonomousDuties.js', () => { assert.ok(exists('slack-agents/utils/autonomousDuties.js'), 'missing cited module: slack-agents/utils/autonomousDuties.js'); });
test('cited module exists: slack-agents/utils/anthropic.js', () => { assert.ok(exists('slack-agents/utils/anthropic.js'), 'missing cited module: slack-agents/utils/anthropic.js'); });
test('cited module exists: slack-agents/engine/directivePoll.js', () => { assert.ok(exists('slack-agents/engine/directivePoll.js'), 'missing cited module: slack-agents/engine/directivePoll.js'); });
