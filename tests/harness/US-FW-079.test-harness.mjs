// US-FW-079 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-159-execpm-team-decomposition.feature', () => { assert.ok(exists('slack-agents/engine/features/us-159-execpm-team-decomposition.feature'), 'missing cited suite: slack-agents/engine/features/us-159-execpm-team-decomposition.feature'); });
test('cited suite exists: slack-agents/engine/tests/task-decomposition.test.js', () => { assert.ok(exists('slack-agents/engine/tests/task-decomposition.test.js'), 'missing cited suite: slack-agents/engine/tests/task-decomposition.test.js'); });
test('cited module exists: slack-agents/utils/taskDecomposition.js', () => { assert.ok(exists('slack-agents/utils/taskDecomposition.js'), 'missing cited module: slack-agents/utils/taskDecomposition.js'); });
test('implementation symbol decomposeCreateTask present in a cited module', () => { assert.ok(['tests/harness/US-FW-079.test-harness.mjs', 'slack-agents/utils/taskDecomposition.js'].some((m) => read(m).includes('decomposeCreateTask')), 'symbol decomposeCreateTask not found in any cited module'); });
test('implementation symbol buildTeamDelegationMessages present in a cited module', () => { assert.ok(['tests/harness/US-FW-079.test-harness.mjs', 'slack-agents/utils/taskDecomposition.js'].some((m) => read(m).includes('buildTeamDelegationMessages')), 'symbol buildTeamDelegationMessages not found in any cited module'); });
test('implementation symbol checkTeamWorkReply present in a cited module', () => { assert.ok(['tests/harness/US-FW-079.test-harness.mjs', 'slack-agents/utils/taskDecomposition.js'].some((m) => read(m).includes('checkTeamWorkReply')), 'symbol checkTeamWorkReply not found in any cited module'); });
