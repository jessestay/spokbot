// US-FW-212 — criterion-evidence harness (Dec 23, 2026, Worf build, Captain's Log card 3242).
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
test('cited corpus exists: steward/tests/decision-corpus.json', () => { assert.ok(exists('steward/tests/decision-corpus.json'), 'missing cited corpus: steward/tests/decision-corpus.json'); });
test('cited suite exists: hands/servers/worf-gate/tests/decisionCorpus.test.js', () => { assert.ok(exists('hands/servers/worf-gate/tests/decisionCorpus.test.js'), 'missing cited suite: hands/servers/worf-gate/tests/decisionCorpus.test.js'); });
test('canonical policy source exists: steward/config/policy.json is consumed by the gate', () => { assert.ok(exists('hands/servers/worf-gate/src/gateCore.js') && read('hands/servers/worf-gate/src/gateCore.js').includes('canonicalPolicy'), 'gate core does not consume the canonical policy source yet'); });
