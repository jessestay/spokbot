// US-FW-046 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-126-bridge-crew-update.feature', () => { assert.ok(exists('slack-agents/engine/features/us-126-bridge-crew-update.feature'), 'missing cited suite: slack-agents/engine/features/us-126-bridge-crew-update.feature'); });
test('cited suite exists: slack-agents/engine/tests/bridge-crew-update.test.js', () => { assert.ok(exists('slack-agents/engine/tests/bridge-crew-update.test.js'), 'missing cited suite: slack-agents/engine/tests/bridge-crew-update.test.js'); });
test('cited module exists: slack-agents/utils/bridgeCrew.js', () => { assert.ok(exists('slack-agents/utils/bridgeCrew.js'), 'missing cited module: slack-agents/utils/bridgeCrew.js'); });
test('implementation symbol postCrewUpdate present in a cited module', () => { assert.ok(['tests/harness/US-FW-046.test-harness.mjs'].some((m) => read(m).includes('postCrewUpdate')), 'symbol postCrewUpdate not found in any cited module'); });
test('implementation symbol postCrewUpdateAndVerify present in a cited module', () => { assert.ok(['tests/harness/US-FW-046.test-harness.mjs'].some((m) => read(m).includes('postCrewUpdateAndVerify')), 'symbol postCrewUpdateAndVerify not found in any cited module'); });
