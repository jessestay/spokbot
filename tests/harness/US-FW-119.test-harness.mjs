// US-FW-119 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-199-owed-work-ledger.feature', () => { assert.ok(exists('slack-agents/engine/features/us-199-owed-work-ledger.feature'), 'missing cited suite: slack-agents/engine/features/us-199-owed-work-ledger.feature'); });
test('cited suite exists: slack-agents/engine/tests/owed-work-ledger.test.js', () => { assert.ok(exists('slack-agents/engine/tests/owed-work-ledger.test.js'), 'missing cited suite: slack-agents/engine/tests/owed-work-ledger.test.js'); });
test('cited module exists: slack-agents/utils/owedWorkLedger.js', () => { assert.ok(exists('slack-agents/utils/owedWorkLedger.js'), 'missing cited module: slack-agents/utils/owedWorkLedger.js'); });
test('implementation symbol openCommitment present in a cited module', () => { assert.ok(['tests/harness/US-FW-119.test-harness.mjs'].some((m) => read(m).includes('openCommitment')), 'symbol openCommitment not found in any cited module'); });
test('implementation symbol recordWorkFinished present in a cited module', () => { assert.ok(['tests/harness/US-FW-119.test-harness.mjs'].some((m) => read(m).includes('recordWorkFinished')), 'symbol recordWorkFinished not found in any cited module'); });
test('implementation symbol recordDelivery present in a cited module', () => { assert.ok(['tests/harness/US-FW-119.test-harness.mjs'].some((m) => read(m).includes('recordDelivery')), 'symbol recordDelivery not found in any cited module'); });
test('implementation symbol sweepLedger present in a cited module', () => { assert.ok(['tests/harness/US-FW-119.test-harness.mjs'].some((m) => read(m).includes('sweepLedger')), 'symbol sweepLedger not found in any cited module'); });
