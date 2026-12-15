// US-FW-011 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/tests/kernel-m1-758.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m1-758.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m1-758.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m1-arrowdialects.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m1-arrowdialects.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m1-arrowdialects.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m1-leakdialects.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m1-leakdialects.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m1-leakdialects.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m1-verify.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m1-verify.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m1-verify.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m2-strict.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m2-strict.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m2-strict.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m2-workflow.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m2-workflow.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m2-workflow.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m3-gate.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m3-gate.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m3-gate.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m3-loop.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m3-loop.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m3-loop.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m3-stamp.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m3-stamp.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m3-stamp.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m3-verifyid.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m3-verifyid.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m3-verifyid.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m4-healer.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m4-healer.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m4-healer.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-m5-timeout.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-m5-timeout.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-m5-timeout.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-breaker.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-breaker.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-breaker.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-resilience.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-resilience.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-resilience.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p1-gate.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p1-gate.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p1-gate.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p2-harness.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p2-harness.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p2-harness.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p2-mcp.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p2-mcp.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p2-mcp.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p2-tools.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p2-tools.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p2-tools.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p2-wordpress.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p2-wordpress.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p2-wordpress.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-content-batch.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-content-batch.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-content-batch.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-content-batch-r4.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-content-batch-r4.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-content-batch-r4.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-content-batch-r5.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-content-batch-r5.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-content-batch-r5.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-postconditions.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-postconditions.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-postconditions.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-signals.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-signals.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-signals.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p4-liveness.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p4-liveness.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p4-liveness.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p3-vikunja-tool.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p3-vikunja-tool.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p3-vikunja-tool.test.js'); });
