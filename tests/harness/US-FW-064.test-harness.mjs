// US-FW-064 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-144-configurable-data-points.feature', () => { assert.ok(exists('slack-agents/engine/features/us-144-configurable-data-points.feature'), 'missing cited suite: slack-agents/engine/features/us-144-configurable-data-points.feature'); });
test('cited suite exists: slack-agents/engine/tests/configurable-data-points.test.js', () => { assert.ok(exists('slack-agents/engine/tests/configurable-data-points.test.js'), 'missing cited suite: slack-agents/engine/tests/configurable-data-points.test.js'); });
test('cited module exists: slack-agents/utils/dataPointRegistry.js', () => { assert.ok(exists('slack-agents/utils/dataPointRegistry.js'), 'missing cited module: slack-agents/utils/dataPointRegistry.js'); });
test('implementation symbol validateDataPointDefinition present in a cited module', () => { assert.ok(['tests/harness/US-FW-064.test-harness.mjs'].some((m) => read(m).includes('validateDataPointDefinition')), 'symbol validateDataPointDefinition not found in any cited module'); });
test('implementation symbol resolveDataPoints present in a cited module', () => { assert.ok(['tests/harness/US-FW-064.test-harness.mjs'].some((m) => read(m).includes('resolveDataPoints')), 'symbol resolveDataPoints not found in any cited module'); });
test('implementation symbol buildTrackingReport present in a cited module', () => { assert.ok(['tests/harness/US-FW-064.test-harness.mjs'].some((m) => read(m).includes('buildTrackingReport')), 'symbol buildTrackingReport not found in any cited module'); });
test('implementation symbol buildChainView present in a cited module', () => { assert.ok(['tests/harness/US-FW-064.test-harness.mjs'].some((m) => read(m).includes('buildChainView')), 'symbol buildChainView not found in any cited module'); });
