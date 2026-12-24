// US-FW-211 — criterion-evidence harness (Dec 23, 2026, Worf build, Captain's Log card 3241).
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
test('cited suite exists: slack-agents/engine/tests/federation.test.js', () => { assert.ok(exists('slack-agents/engine/tests/federation.test.js'), 'missing cited suite: slack-agents/engine/tests/federation.test.js'); });
test('cited module exists: slack-agents/utils/federation.js', () => { assert.ok(exists('slack-agents/utils/federation.js'), 'missing cited module: slack-agents/utils/federation.js'); });
test('implementation symbol decideFederationShare present in a cited module', () => { assert.ok(['slack-agents/utils/federation.js'].some((m) => exists(m) && read(m).includes('decideFederationShare')), 'symbol decideFederationShare not found in any cited module'); });
test('gate policy carries the federation destination kind', () => { assert.ok(exists('hands/servers/worf-gate/policy.json') && read('hands/servers/worf-gate/policy.json').includes('federation'), 'gate policy has no federation entries yet'); });
