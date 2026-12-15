// US-FW-055 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-135-memory-injection-wiring.feature', () => { assert.ok(exists('slack-agents/engine/features/us-135-memory-injection-wiring.feature'), 'missing cited suite: slack-agents/engine/features/us-135-memory-injection-wiring.feature'); });
test('cited suite exists: slack-agents/engine/tests/memory-injection-wiring.test.js', () => { assert.ok(exists('slack-agents/engine/tests/memory-injection-wiring.test.js'), 'missing cited suite: slack-agents/engine/tests/memory-injection-wiring.test.js'); });
test('cited module exists: slack-agents/utils/memoryInjection.js', () => { assert.ok(exists('slack-agents/utils/memoryInjection.js'), 'missing cited module: slack-agents/utils/memoryInjection.js'); });
test('implementation symbol buildMemoryInjection present in a cited module', () => { assert.ok(['tests/harness/US-FW-055.test-harness.mjs', 'slack-agents/utils/memoryInjection.js'].some((m) => read(m).includes('buildMemoryInjection')), 'symbol buildMemoryInjection not found in any cited module'); });
test('implementation symbol appendMemoryContext present in a cited module', () => { assert.ok(['tests/harness/US-FW-055.test-harness.mjs', 'slack-agents/utils/memoryInjection.js'].some((m) => read(m).includes('appendMemoryContext')), 'symbol appendMemoryContext not found in any cited module'); });
test('implementation symbol recordTaskMemory present in a cited module', () => { assert.ok(['tests/harness/US-FW-055.test-harness.mjs', 'slack-agents/utils/memoryInjection.js'].some((m) => read(m).includes('recordTaskMemory')), 'symbol recordTaskMemory not found in any cited module'); });
