// US-FW-070 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-150-tool-content-injection-guard.feature', () => { assert.ok(exists('slack-agents/engine/features/us-150-tool-content-injection-guard.feature'), 'missing cited suite: slack-agents/engine/features/us-150-tool-content-injection-guard.feature'); });
test('cited suite exists: slack-agents/engine/tests/tool-content-guard.test.js', () => { assert.ok(exists('slack-agents/engine/tests/tool-content-guard.test.js'), 'missing cited suite: slack-agents/engine/tests/tool-content-guard.test.js'); });
test('cited module exists: slack-agents/utils/toolContentGuard.js', () => { assert.ok(exists('slack-agents/utils/toolContentGuard.js'), 'missing cited module: slack-agents/utils/toolContentGuard.js'); });
test('cited module exists: slack-agents/utils/agentTools.js', () => { assert.ok(exists('slack-agents/utils/agentTools.js'), 'missing cited module: slack-agents/utils/agentTools.js'); });
test('cited module exists: slack-agents/utils/anthropic.js', () => { assert.ok(exists('slack-agents/utils/anthropic.js'), 'missing cited module: slack-agents/utils/anthropic.js'); });
test('implementation symbol wrapToolResultAsData present in a cited module', () => { assert.ok(['tests/harness/US-FW-070.test-harness.mjs', 'slack-agents/utils/toolContentGuard.js', 'slack-agents/utils/agentTools.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('wrapToolResultAsData')), 'symbol wrapToolResultAsData not found in any cited module'); });
test('implementation symbol findEmbeddedInstructions present in a cited module', () => { assert.ok(['tests/harness/US-FW-070.test-harness.mjs', 'slack-agents/utils/toolContentGuard.js', 'slack-agents/utils/agentTools.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('findEmbeddedInstructions')), 'symbol findEmbeddedInstructions not found in any cited module'); });
test('implementation symbol hasEmbeddedInstruction present in a cited module', () => { assert.ok(['tests/harness/US-FW-070.test-harness.mjs', 'slack-agents/utils/toolContentGuard.js', 'slack-agents/utils/agentTools.js', 'slack-agents/utils/anthropic.js'].some((m) => read(m).includes('hasEmbeddedInstruction')), 'symbol hasEmbeddedInstruction not found in any cited module'); });
