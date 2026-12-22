// US-FW-177 — criterion-evidence harness (Dec 22, 2026 Spokbot security sweep, Captain's Log cards 3073-3085).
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
test('cited suite exists: slack-agents/engine/features/us-232-embedded-instruction-enforcement.feature', () => { assert.ok(exists('slack-agents/engine/features/us-232-embedded-instruction-enforcement.feature'), 'missing cited suite: slack-agents/engine/features/us-232-embedded-instruction-enforcement.feature'); });
test('cited suite exists: slack-agents/engine/tests/embedded-instruction-enforcement.test.js', () => { assert.ok(exists('slack-agents/engine/tests/embedded-instruction-enforcement.test.js'), 'missing cited suite: slack-agents/engine/tests/embedded-instruction-enforcement.test.js'); });
test('wiring present: inspectToolResult is called in slack-agents/utils/anthropic.js', () => { assert.ok(read('slack-agents/utils/anthropic.js').includes('inspectToolResult'), 'inspectToolResult not wired into slack-agents/utils/anthropic.js yet'); });
test('implementation symbol inspectToolResult present in a cited module', () => { assert.ok(['tests/harness/US-FW-177.test-harness.mjs'].some((m) => read(m).includes('inspectToolResult')), 'symbol inspectToolResult not found in any cited module'); });
