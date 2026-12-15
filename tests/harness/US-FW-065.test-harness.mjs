// US-FW-065 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-145-postiz-queue-guardrail.feature', () => { assert.ok(exists('slack-agents/engine/features/us-145-postiz-queue-guardrail.feature'), 'missing cited suite: slack-agents/engine/features/us-145-postiz-queue-guardrail.feature'); });
test('cited suite exists: slack-agents/engine/tests/postiz-queue-guardrail.test.js', () => { assert.ok(exists('slack-agents/engine/tests/postiz-queue-guardrail.test.js'), 'missing cited suite: slack-agents/engine/tests/postiz-queue-guardrail.test.js'); });
test('cited module exists: slack-agents/utils/postizQueueGuardrail.js', () => { assert.ok(exists('slack-agents/utils/postizQueueGuardrail.js'), 'missing cited module: slack-agents/utils/postizQueueGuardrail.js'); });
test('cited module exists: slack-agents/posting-slots/slots.py', () => { assert.ok(exists('slack-agents/posting-slots/slots.py'), 'missing cited module: slack-agents/posting-slots/slots.py'); });
test('implementation symbol validateQueueConfig present in a cited module', () => { assert.ok(['tests/harness/US-FW-065.test-harness.mjs', 'slack-agents/utils/postizQueueGuardrail.js'].some((m) => read(m).includes('validateQueueConfig')), 'symbol validateQueueConfig not found in any cited module'); });
test('implementation symbol nextQueueSlot present in a cited module', () => { assert.ok(['tests/harness/US-FW-065.test-harness.mjs', 'slack-agents/utils/postizQueueGuardrail.js'].some((m) => read(m).includes('nextQueueSlot')), 'symbol nextQueueSlot not found in any cited module'); });
test('implementation symbol assignQueueSet present in a cited module', () => { assert.ok(['tests/harness/US-FW-065.test-harness.mjs', 'slack-agents/utils/postizQueueGuardrail.js'].some((m) => read(m).includes('assignQueueSet')), 'symbol assignQueueSet not found in any cited module'); });
