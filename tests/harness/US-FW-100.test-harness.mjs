// US-FW-100 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-180-synthesis-only-parent.feature', () => { assert.ok(exists('slack-agents/engine/features/us-180-synthesis-only-parent.feature'), 'missing cited suite: slack-agents/engine/features/us-180-synthesis-only-parent.feature'); });
test('cited suite exists: slack-agents/engine/tests/synthesis-only-gwt.test.js', () => { assert.ok(exists('slack-agents/engine/tests/synthesis-only-gwt.test.js'), 'missing cited suite: slack-agents/engine/tests/synthesis-only-gwt.test.js'); });
test('cited suite exists: slack-agents/engine/tests/synthesis-only-execpm.test.js', () => { assert.ok(exists('slack-agents/engine/tests/synthesis-only-execpm.test.js'), 'missing cited suite: slack-agents/engine/tests/synthesis-only-execpm.test.js'); });
test('cited module exists: slack-agents/utils/anthropic.js', () => { assert.ok(exists('slack-agents/utils/anthropic.js'), 'missing cited module: slack-agents/utils/anthropic.js'); });
test('cited module exists: slack-agents/agents/execPM.js', () => { assert.ok(exists('slack-agents/agents/execPM.js'), 'missing cited module: slack-agents/agents/execPM.js'); });
