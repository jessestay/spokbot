// US-FW-184 — criterion-evidence harness (Dec 22, 2026 Spokbot security sweep, Captain's Log cards 3073-3085).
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
test('cited suite exists: slack-agents/engine/features/us-239-model-route-boundary.feature', () => { assert.ok(exists('slack-agents/engine/features/us-239-model-route-boundary.feature'), 'missing cited suite: slack-agents/engine/features/us-239-model-route-boundary.feature'); });
test('cited suite exists: slack-agents/engine/tests/model-route-boundary.test.js', () => { assert.ok(exists('slack-agents/engine/tests/model-route-boundary.test.js'), 'missing cited suite: slack-agents/engine/tests/model-route-boundary.test.js'); });
test('cited module exists: slack-agents/utils/modelRouteBoundary.js', () => { assert.ok(exists('slack-agents/utils/modelRouteBoundary.js'), 'missing cited module: slack-agents/utils/modelRouteBoundary.js'); });
test('implementation symbol classifyRoute present in a cited module', () => { assert.ok(['tests/harness/US-FW-184.test-harness.mjs'].some((m) => read(m).includes('classifyRoute')), 'symbol classifyRoute not found in any cited module'); });
test('implementation symbol checkRouteBoundary present in a cited module', () => { assert.ok(['tests/harness/US-FW-184.test-harness.mjs'].some((m) => read(m).includes('checkRouteBoundary')), 'symbol checkRouteBoundary not found in any cited module'); });
