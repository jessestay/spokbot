// US-FW-054 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-134-shared-user-facts.feature', () => { assert.ok(exists('slack-agents/engine/features/us-134-shared-user-facts.feature'), 'missing cited suite: slack-agents/engine/features/us-134-shared-user-facts.feature'); });
test('cited suite exists: slack-agents/engine/tests/shared-user-facts.test.js', () => { assert.ok(exists('slack-agents/engine/tests/shared-user-facts.test.js'), 'missing cited suite: slack-agents/engine/tests/shared-user-facts.test.js'); });
test('cited suite exists: slack-agents/engine/tests/memory-teach-wiring.test.js', () => { assert.ok(exists('slack-agents/engine/tests/memory-teach-wiring.test.js'), 'missing cited suite: slack-agents/engine/tests/memory-teach-wiring.test.js'); });
test('cited module exists: slack-agents/utils/sharedUserFacts.js', () => { assert.ok(exists('slack-agents/utils/sharedUserFacts.js'), 'missing cited module: slack-agents/utils/sharedUserFacts.js'); });
test('cited module exists: slack-agents/utils/agentMemory.js', () => { assert.ok(exists('slack-agents/utils/agentMemory.js'), 'missing cited module: slack-agents/utils/agentMemory.js'); });
test('implementation symbol rememberSharedFact present in a cited module', () => { assert.ok(['tests/harness/US-FW-054.test-harness.mjs', 'slack-agents/utils/sharedUserFacts.js', 'slack-agents/utils/agentMemory.js'].some((m) => read(m).includes('rememberSharedFact')), 'symbol rememberSharedFact not found in any cited module'); });
test('implementation symbol recallSharedFacts present in a cited module', () => { assert.ok(['tests/harness/US-FW-054.test-harness.mjs', 'slack-agents/utils/sharedUserFacts.js', 'slack-agents/utils/agentMemory.js'].some((m) => read(m).includes('recallSharedFacts')), 'symbol recallSharedFacts not found in any cited module'); });
test('implementation symbol recallForAgent present in a cited module', () => { assert.ok(['tests/harness/US-FW-054.test-harness.mjs', 'slack-agents/utils/sharedUserFacts.js', 'slack-agents/utils/agentMemory.js'].some((m) => read(m).includes('recallForAgent')), 'symbol recallForAgent not found in any cited module'); });
test('implementation symbol buildSharedFactsContext present in a cited module', () => { assert.ok(['tests/harness/US-FW-054.test-harness.mjs', 'slack-agents/utils/sharedUserFacts.js', 'slack-agents/utils/agentMemory.js'].some((m) => read(m).includes('buildSharedFactsContext')), 'symbol buildSharedFactsContext not found in any cited module'); });
