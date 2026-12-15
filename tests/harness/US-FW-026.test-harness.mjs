// US-FW-026 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/tests/directiveRetryQueue.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directiveRetryQueue.test.js'), 'missing cited suite: slack-agents/engine/tests/directiveRetryQueue.test.js'); });
test('cited suite exists: slack-agents/engine/tests/single-processor.test.js', () => { assert.ok(exists('slack-agents/engine/tests/single-processor.test.js'), 'missing cited suite: slack-agents/engine/tests/single-processor.test.js'); });
test('cited suite exists: slack-agents/engine/tests/taskContract.test.js', () => { assert.ok(exists('slack-agents/engine/tests/taskContract.test.js'), 'missing cited suite: slack-agents/engine/tests/taskContract.test.js'); });
test('cited suite exists: slack-agents/engine/tests/post-verification.test.js', () => { assert.ok(exists('slack-agents/engine/tests/post-verification.test.js'), 'missing cited suite: slack-agents/engine/tests/post-verification.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-agent-alias-acceptance.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-agent-alias-acceptance.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-agent-alias-acceptance.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-channel-coverage.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-channel-coverage.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-channel-coverage.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-coo-routing.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-coo-routing.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-coo-routing.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-researcher-routing.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-researcher-routing.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-researcher-routing.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-served-routes.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-served-routes.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-served-routes.test.js'); });
test('cited suite exists: slack-agents/engine/tests/directive-staging-tools.test.js', () => { assert.ok(exists('slack-agents/engine/tests/directive-staging-tools.test.js'), 'missing cited suite: slack-agents/engine/tests/directive-staging-tools.test.js'); });
