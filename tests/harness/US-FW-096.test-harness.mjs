// US-FW-096 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-176-parent-orchestration-evidence.feature', () => { assert.ok(exists('slack-agents/engine/features/us-176-parent-orchestration-evidence.feature'), 'missing cited suite: slack-agents/engine/features/us-176-parent-orchestration-evidence.feature'); });
test('cited suite exists: slack-agents/engine/tests/parent-orchestration-evidence.test.js', () => { assert.ok(exists('slack-agents/engine/tests/parent-orchestration-evidence.test.js'), 'missing cited suite: slack-agents/engine/tests/parent-orchestration-evidence.test.js'); });
test('cited module exists: slack-agents/utils/orchestrationEvidence.js', () => { assert.ok(exists('slack-agents/utils/orchestrationEvidence.js'), 'missing cited module: slack-agents/utils/orchestrationEvidence.js'); });
test('implementation symbol countSubResultEvidence present in a cited module', () => { assert.ok(['tests/harness/US-FW-096.test-harness.mjs', 'slack-agents/utils/orchestrationEvidence.js'].some((m) => read(m).includes('countSubResultEvidence')), 'symbol countSubResultEvidence not found in any cited module'); });
test('implementation symbol hasSubResultEvidence present in a cited module', () => { assert.ok(['tests/harness/US-FW-096.test-harness.mjs', 'slack-agents/utils/orchestrationEvidence.js'].some((m) => read(m).includes('hasSubResultEvidence')), 'symbol hasSubResultEvidence not found in any cited module'); });
test('implementation symbol decideTextOnlyAnswer present in a cited module', () => { assert.ok(['tests/harness/US-FW-096.test-harness.mjs', 'slack-agents/utils/orchestrationEvidence.js'].some((m) => read(m).includes('decideTextOnlyAnswer')), 'symbol decideTextOnlyAnswer not found in any cited module'); });
test('implementation symbol hasCheckpointEvidence present in a cited module', () => { assert.ok(['tests/harness/US-FW-096.test-harness.mjs', 'slack-agents/utils/orchestrationEvidence.js'].some((m) => read(m).includes('hasCheckpointEvidence')), 'symbol hasCheckpointEvidence not found in any cited module'); });
