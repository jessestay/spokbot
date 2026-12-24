// US-FW-210 — criterion-evidence harness (Dec 23, 2026, Worf build, Captain's Log card 3240).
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
test('cited suite exists: slack-agents/tests/worf-gate-coverage.test.js', () => { assert.ok(exists('slack-agents/tests/worf-gate-coverage.test.js'), 'missing cited suite: slack-agents/tests/worf-gate-coverage.test.js'); });
test('cited module exists: slack-agents/utils/gateRedaction.js', () => { assert.ok(exists('slack-agents/utils/gateRedaction.js'), 'missing cited module: slack-agents/utils/gateRedaction.js'); });
test('implementation symbol applyRedaction present in a cited module', () => { assert.ok(['slack-agents/utils/gateRedaction.js'].some((m) => exists(m) && read(m).includes('applyRedaction')), 'symbol applyRedaction not found in any cited module'); });
test('implementation symbol assertAllFlowsWired present in a cited module', () => { assert.ok(['slack-agents/utils/worfGateCoverage.js'].some((m) => exists(m) && read(m).includes('assertAllFlowsWired')), 'symbol assertAllFlowsWired not found in any cited module'); });
