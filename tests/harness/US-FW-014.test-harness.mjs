// US-FW-014 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/tests/ics-adapters.test.js', () => { assert.ok(exists('slack-agents/tests/ics-adapters.test.js'), 'missing cited suite: slack-agents/tests/ics-adapters.test.js'); });
test('cited suite exists: slack-agents/tests/ics-audit.test.js', () => { assert.ok(exists('slack-agents/tests/ics-audit.test.js'), 'missing cited suite: slack-agents/tests/ics-audit.test.js'); });
test('cited suite exists: slack-agents/tests/ics-bus.test.js', () => { assert.ok(exists('slack-agents/tests/ics-bus.test.js'), 'missing cited suite: slack-agents/tests/ics-bus.test.js'); });
test('cited suite exists: slack-agents/tests/ics-client.test.js', () => { assert.ok(exists('slack-agents/tests/ics-client.test.js'), 'missing cited suite: slack-agents/tests/ics-client.test.js'); });
test('cited suite exists: slack-agents/tests/ics-digest.test.js', () => { assert.ok(exists('slack-agents/tests/ics-digest.test.js'), 'missing cited suite: slack-agents/tests/ics-digest.test.js'); });
test('cited suite exists: slack-agents/tests/ics-mcp.test.js', () => { assert.ok(exists('slack-agents/tests/ics-mcp.test.js'), 'missing cited suite: slack-agents/tests/ics-mcp.test.js'); });
test('cited suite exists: slack-agents/tests/ics-registry.test.js', () => { assert.ok(exists('slack-agents/tests/ics-registry.test.js'), 'missing cited suite: slack-agents/tests/ics-registry.test.js'); });
test('cited suite exists: slack-agents/tests/ics-schema.test.js', () => { assert.ok(exists('slack-agents/tests/ics-schema.test.js'), 'missing cited suite: slack-agents/tests/ics-schema.test.js'); });
