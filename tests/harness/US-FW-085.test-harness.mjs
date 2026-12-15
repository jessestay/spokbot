// US-FW-085 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-165-checkpoint-resume-shape.feature', () => { assert.ok(exists('slack-agents/engine/features/us-165-checkpoint-resume-shape.feature'), 'missing cited suite: slack-agents/engine/features/us-165-checkpoint-resume-shape.feature'); });
test('cited suite exists: slack-agents/engine/tests/checkpoint-resume-shape.test.js', () => { assert.ok(exists('slack-agents/engine/tests/checkpoint-resume-shape.test.js'), 'missing cited suite: slack-agents/engine/tests/checkpoint-resume-shape.test.js'); });
test('cited module exists: slack-agents/utils/checkpointResumeGuard.js', () => { assert.ok(exists('slack-agents/utils/checkpointResumeGuard.js'), 'missing cited module: slack-agents/utils/checkpointResumeGuard.js'); });
test('implementation symbol assessCheckpointResume present in a cited module', () => { assert.ok(['tests/harness/US-FW-085.test-harness.mjs', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('assessCheckpointResume')), 'symbol assessCheckpointResume not found in any cited module'); });
test('implementation symbol prepareResumeMessages present in a cited module', () => { assert.ok(['tests/harness/US-FW-085.test-harness.mjs', 'slack-agents/utils/checkpointResumeGuard.js'].some((m) => read(m).includes('prepareResumeMessages')), 'symbol prepareResumeMessages not found in any cited module'); });
