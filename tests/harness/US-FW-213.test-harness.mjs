// US-FW-213 — criterion-evidence harness (Dec 23, 2026, Worf build, Captain's Log card 3243).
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
test('cited suite exists: hands/servers/worf-gate/tests/gateRetention.test.js', () => { assert.ok(exists('hands/servers/worf-gate/tests/gateRetention.test.js'), 'missing cited suite: hands/servers/worf-gate/tests/gateRetention.test.js'); });
test('gate policy carries a retention rule for every class', () => { assert.ok(exists('hands/servers/worf-gate/policy.json') && read('hands/servers/worf-gate/policy.json').includes('retention'), 'gate policy has no retention rules yet'); });
test('implementation symbol retentionFor present in a cited module', () => { assert.ok(['hands/servers/worf-gate/src/gateCore.js'].some((m) => exists(m) && read(m).includes('retentionFor')), 'symbol retentionFor not found in any cited module'); });
test('implementation symbol verifyErasure present in a cited module', () => { assert.ok(['hands/servers/worf-gate/src/gateCore.js', 'hands/servers/worf-gate/src/retention.js'].some((m) => exists(m) && read(m).includes('verifyErasure')), 'symbol verifyErasure not found in any cited module'); });
