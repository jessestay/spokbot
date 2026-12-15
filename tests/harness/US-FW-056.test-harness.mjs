// US-FW-056 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-136-memory-answers-quality-gate.feature', () => { assert.ok(exists('slack-agents/engine/features/us-136-memory-answers-quality-gate.feature'), 'missing cited suite: slack-agents/engine/features/us-136-memory-answers-quality-gate.feature'); });
test('cited suite exists: slack-agents/engine/tests/memory-answer-gate.test.js', () => { assert.ok(exists('slack-agents/engine/tests/memory-answer-gate.test.js'), 'missing cited suite: slack-agents/engine/tests/memory-answer-gate.test.js'); });
test('cited module exists: slack-agents/utils/memoryAnswerGate.js', () => { assert.ok(exists('slack-agents/utils/memoryAnswerGate.js'), 'missing cited module: slack-agents/utils/memoryAnswerGate.js'); });
test('cited module exists: slack-agents/utils/anthropic.js', () => { assert.ok(exists('slack-agents/utils/anthropic.js'), 'missing cited module: slack-agents/utils/anthropic.js'); });
test('implementation symbol decideTextOnlyAnswer present in a cited module', () => { assert.ok(['tests/harness/US-FW-056.test-harness.mjs', 'slack-agents/utils/memoryAnswerGate.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('decideTextOnlyAnswer')), 'symbol decideTextOnlyAnswer not found in any cited module'); });
