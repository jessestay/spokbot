// US-FW-099 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-179-finalize-structured-sub-work.feature', () => { assert.ok(exists('slack-agents/engine/features/us-179-finalize-structured-sub-work.feature'), 'missing cited suite: slack-agents/engine/features/us-179-finalize-structured-sub-work.feature'); });
test('cited suite exists: slack-agents/engine/tests/finalize-structured-sub-work.test.js', () => { assert.ok(exists('slack-agents/engine/tests/finalize-structured-sub-work.test.js'), 'missing cited suite: slack-agents/engine/tests/finalize-structured-sub-work.test.js'); });
test('cited module exists: slack-agents/engine/directiveFinalize.js', () => { assert.ok(exists('slack-agents/engine/directiveFinalize.js'), 'missing cited module: slack-agents/engine/directiveFinalize.js'); });
test('cited module exists: slack-agents/utils/orchestrationEvidence.js', () => { assert.ok(exists('slack-agents/utils/orchestrationEvidence.js'), 'missing cited module: slack-agents/utils/orchestrationEvidence.js'); });
test('implementation symbol assessVerifiableEvidence present in a cited module', () => { assert.ok(['tests/harness/US-FW-099.test-harness.mjs', 'slack-agents/engine/directiveFinalize.js', 'slack-agents/utils/orchestrationEvidence.js'].some((m) => read(m).includes('assessVerifiableEvidence')), 'symbol assessVerifiableEvidence not found in any cited module'); });
