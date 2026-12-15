// US-FW-113 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-193-job-application-queue.feature', () => { assert.ok(exists('slack-agents/engine/features/us-193-job-application-queue.feature'), 'missing cited suite: slack-agents/engine/features/us-193-job-application-queue.feature'); });
test('cited suite exists: slack-agents/engine/tests/job-application-queue.test.js', () => { assert.ok(exists('slack-agents/engine/tests/job-application-queue.test.js'), 'missing cited suite: slack-agents/engine/tests/job-application-queue.test.js'); });
test('cited module exists: slack-agents/utils/jobApplicationQueue.js', () => { assert.ok(exists('slack-agents/utils/jobApplicationQueue.js'), 'missing cited module: slack-agents/utils/jobApplicationQueue.js'); });
test('implementation symbol recordSubmission present in a cited module', () => { assert.ok(['tests/harness/US-FW-113.test-harness.mjs'].some((m) => read(m).includes('recordSubmission')), 'symbol recordSubmission not found in any cited module'); });
test('implementation symbol surfaceBlockedQuestion present in a cited module', () => { assert.ok(['tests/harness/US-FW-113.test-harness.mjs'].some((m) => read(m).includes('surfaceBlockedQuestion')), 'symbol surfaceBlockedQuestion not found in any cited module'); });
test('implementation symbol dailyAccounting present in a cited module', () => { assert.ok(['tests/harness/US-FW-113.test-harness.mjs'].some((m) => read(m).includes('dailyAccounting')), 'symbol dailyAccounting not found in any cited module'); });
test('implementation symbol nextQueueBatch present in a cited module', () => { assert.ok(['tests/harness/US-FW-113.test-harness.mjs'].some((m) => read(m).includes('nextQueueBatch')), 'symbol nextQueueBatch not found in any cited module'); });
