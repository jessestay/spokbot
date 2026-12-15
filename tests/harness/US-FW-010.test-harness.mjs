// US-FW-010 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/tests/durable-a1-checkpoint.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a1-checkpoint.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a1-checkpoint.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-a2-resume.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a2-resume.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a2-resume.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-a3-receipt-note.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a3-receipt-note.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a3-receipt-note.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-a4-compaction.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a4-compaction.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a4-compaction.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-a5-live-experiment.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a5-live-experiment.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a5-live-experiment.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-a5-step-retry.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-a5-step-retry.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-a5-step-retry.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-b1-directive-workflow.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-b1-directive-workflow.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-b1-directive-workflow.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-b2-directive-resume.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-b2-directive-resume.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-b2-directive-resume.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-b3-intake-perms.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-b3-intake-perms.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-b3-intake-perms.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-d-live-experiment.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-d-live-experiment.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-d-live-experiment.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-d1-cache-config.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-d1-cache-config.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-d1-cache-config.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-d2-cache-measurement.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-d2-cache-measurement.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-d2-cache-measurement.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-e1-memory-extract.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-e1-memory-extract.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-e1-memory-extract.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-e2-memory-inject.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-e2-memory-inject.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-e2-memory-inject.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-f1-engine-scan.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-f1-engine-scan.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-f1-engine-scan.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-f2-engine-finalize.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-f2-engine-finalize.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-f2-engine-finalize.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-f3-fallback-poller.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-f3-fallback-poller.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-f3-fallback-poller.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-f4-retirement.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-f4-retirement.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-f4-retirement.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-f5-triggers.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-f5-triggers.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-f5-triggers.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-x1-idempotency.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-x1-idempotency.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-x1-idempotency.test.js'); });
test('cited suite exists: slack-agents/engine/tests/durable-x2-pruning.test.js', () => { assert.ok(exists('slack-agents/engine/tests/durable-x2-pruning.test.js'), 'missing cited suite: slack-agents/engine/tests/durable-x2-pruning.test.js'); });
