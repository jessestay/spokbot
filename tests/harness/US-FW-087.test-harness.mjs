// US-FW-087 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-167-terminal-checkpoint-evidence.feature', () => { assert.ok(exists('slack-agents/engine/features/us-167-terminal-checkpoint-evidence.feature'), 'missing cited suite: slack-agents/engine/features/us-167-terminal-checkpoint-evidence.feature'); });
test('cited suite exists: slack-agents/engine/tests/checkpoint-terminal-evidence.test.js', () => { assert.ok(exists('slack-agents/engine/tests/checkpoint-terminal-evidence.test.js'), 'missing cited suite: slack-agents/engine/tests/checkpoint-terminal-evidence.test.js'); });
test('cited module exists: slack-agents/utils/checkpointResumeGuard.js', () => { assert.ok(exists('slack-agents/utils/checkpointResumeGuard.js'), 'missing cited module: slack-agents/utils/checkpointResumeGuard.js'); });
test('cited module exists: slack-agents/utils/anthropic.js', () => { assert.ok(exists('slack-agents/utils/anthropic.js'), 'missing cited module: slack-agents/utils/anthropic.js'); });
test('implementation symbol hasCheckpointEvidence present in a cited module', () => { assert.ok(['tests/harness/US-FW-087.test-harness.mjs', 'slack-agents/utils/checkpointResumeGuard.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('hasCheckpointEvidence')), 'symbol hasCheckpointEvidence not found in any cited module'); });
test('implementation symbol assessTerminalOutcome present in a cited module', () => { assert.ok(['tests/harness/US-FW-087.test-harness.mjs', 'slack-agents/utils/checkpointResumeGuard.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('assessTerminalOutcome')), 'symbol assessTerminalOutcome not found in any cited module'); });
