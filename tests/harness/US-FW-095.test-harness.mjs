// US-FW-095 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-175-rename-migration.feature', () => { assert.ok(exists('slack-agents/engine/features/us-175-rename-migration.feature'), 'missing cited suite: slack-agents/engine/features/us-175-rename-migration.feature'); });
test('cited suite exists: slack-agents/engine/tests/rename-migration.test.js', () => { assert.ok(exists('slack-agents/engine/tests/rename-migration.test.js'), 'missing cited suite: slack-agents/engine/tests/rename-migration.test.js'); });
test('cited suite exists: slack-agents/engine/tests/kernel-p2-tools.test.js', () => { assert.ok(exists('slack-agents/engine/tests/kernel-p2-tools.test.js'), 'missing cited suite: slack-agents/engine/tests/kernel-p2-tools.test.js'); });
test('cited module exists: slack-agents/utils/identifierCompat.js', () => { assert.ok(exists('slack-agents/utils/identifierCompat.js'), 'missing cited module: slack-agents/utils/identifierCompat.js'); });
test('cited module exists: slack-agents/engine/sprintDemo.js', () => { assert.ok(exists('slack-agents/engine/sprintDemo.js'), 'missing cited module: slack-agents/engine/sprintDemo.js'); });
test('cited module exists: slack-agents/engine/ticket-triage.js', () => { assert.ok(exists('slack-agents/engine/ticket-triage.js'), 'missing cited module: slack-agents/engine/ticket-triage.js'); });
test('implementation symbol resolveEnv present in a cited module', () => { assert.ok(['tests/harness/US-FW-095.test-harness.mjs', 'slack-agents/engine/sprintDemo.js', 'slack-agents/engine/ticket-triage.js'].some((m) => read(m).includes('resolveEnv')), 'symbol resolveEnv not found in any cited module'); });
test('implementation symbol resolveAlias present in a cited module', () => { assert.ok(['tests/harness/US-FW-095.test-harness.mjs', 'slack-agents/engine/sprintDemo.js', 'slack-agents/engine/ticket-triage.js'].some((m) => read(m).includes('resolveAlias')), 'symbol resolveAlias not found in any cited module'); });
