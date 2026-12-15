// US-FW-063 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-143-memory-inspection.feature', () => { assert.ok(exists('slack-agents/engine/features/us-143-memory-inspection.feature'), 'missing cited suite: slack-agents/engine/features/us-143-memory-inspection.feature'); });
test('cited suite exists: slack-agents/engine/tests/memory-inspection.test.js', () => { assert.ok(exists('slack-agents/engine/tests/memory-inspection.test.js'), 'missing cited suite: slack-agents/engine/tests/memory-inspection.test.js'); });
test('cited module exists: slack-agents/utils/memoryInspection.js', () => { assert.ok(exists('slack-agents/utils/memoryInspection.js'), 'missing cited module: slack-agents/utils/memoryInspection.js'); });
test('implementation symbol classifyMemoryInspectionRequest present in a cited module', () => { assert.ok(['tests/harness/US-FW-063.test-harness.mjs', 'slack-agents/utils/memoryInspection.js'].some((m) => read(m).includes('classifyMemoryInspectionRequest')), 'symbol classifyMemoryInspectionRequest not found in any cited module'); });
test('implementation symbol buildMemoryInspection present in a cited module', () => { assert.ok(['tests/harness/US-FW-063.test-harness.mjs', 'slack-agents/utils/memoryInspection.js'].some((m) => read(m).includes('buildMemoryInspection')), 'symbol buildMemoryInspection not found in any cited module'); });
test('implementation symbol buildWorkLog present in a cited module', () => { assert.ok(['tests/harness/US-FW-063.test-harness.mjs', 'slack-agents/utils/memoryInspection.js'].some((m) => read(m).includes('buildWorkLog')), 'symbol buildWorkLog not found in any cited module'); });
