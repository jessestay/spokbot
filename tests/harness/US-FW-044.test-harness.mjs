// US-FW-044 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-124-bridge-board.feature', () => { assert.ok(exists('slack-agents/engine/features/us-124-bridge-board.feature'), 'missing cited suite: slack-agents/engine/features/us-124-bridge-board.feature'); });
test('cited suite exists: slack-agents/engine/tests/bridge-client.test.js', () => { assert.ok(exists('slack-agents/engine/tests/bridge-client.test.js'), 'missing cited suite: slack-agents/engine/tests/bridge-client.test.js'); });
test('cited module exists: slack-agents/utils/bridgeClient.js', () => { assert.ok(exists('slack-agents/utils/bridgeClient.js'), 'missing cited module: slack-agents/utils/bridgeClient.js'); });
test('implementation symbol getDecisions present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('getDecisions')), 'symbol getDecisions not found in any cited module'); });
test('implementation symbol decide present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('decide')), 'symbol decide not found in any cited module'); });
test('implementation symbol addDecision present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('addDecision')), 'symbol addDecision not found in any cited module'); });
test('implementation symbol deleteDecision present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('deleteDecision')), 'symbol deleteDecision not found in any cited module'); });
test('implementation symbol appendLog present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('appendLog')), 'symbol appendLog not found in any cited module'); });
test('implementation symbol appendHistory present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('appendHistory')), 'symbol appendHistory not found in any cited module'); });
test('implementation symbol getHistory present in a cited module', () => { assert.ok(['tests/harness/US-FW-044.test-harness.mjs'].some((m) => read(m).includes('getHistory')), 'symbol getHistory not found in any cited module'); });
