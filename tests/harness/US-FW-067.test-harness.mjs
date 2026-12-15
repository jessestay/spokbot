// US-FW-067 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-147-dm-intake.feature', () => { assert.ok(exists('slack-agents/engine/features/us-147-dm-intake.feature'), 'missing cited suite: slack-agents/engine/features/us-147-dm-intake.feature'); });
test('cited suite exists: slack-agents/engine/tests/dm-intake.test.js', () => { assert.ok(exists('slack-agents/engine/tests/dm-intake.test.js'), 'missing cited suite: slack-agents/engine/tests/dm-intake.test.js'); });
test('cited suite exists: slack-agents/engine/tests/dm-intake-wiring.test.js', () => { assert.ok(exists('slack-agents/engine/tests/dm-intake-wiring.test.js'), 'missing cited suite: slack-agents/engine/tests/dm-intake-wiring.test.js'); });
test('cited module exists: slack-agents/utils/dmIntake.js', () => { assert.ok(exists('slack-agents/utils/dmIntake.js'), 'missing cited module: slack-agents/utils/dmIntake.js'); });
test('cited module exists: slack-agents/utils/dm.js', () => { assert.ok(exists('slack-agents/utils/dm.js'), 'missing cited module: slack-agents/utils/dm.js'); });
test('cited module exists: slack-agents/engine/directiveScan.js', () => { assert.ok(exists('slack-agents/engine/directiveScan.js'), 'missing cited module: slack-agents/engine/directiveScan.js'); });
test('cited module exists: slack-agents/engine/directivePoll.js', () => { assert.ok(exists('slack-agents/engine/directivePoll.js'), 'missing cited module: slack-agents/engine/directivePoll.js'); });
test('implementation symbol isDMChannelId present in a cited module', () => { assert.ok(['tests/harness/US-FW-067.test-harness.mjs', 'slack-agents/utils/dmIntake.js', 'slack-agents/utils/dm.js', 'slack-agents/engine/directiveScan.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('isDMChannelId')), 'symbol isDMChannelId not found in any cited module'); });
test('implementation symbol discoverDMChannels present in a cited module', () => { assert.ok(['tests/harness/US-FW-067.test-harness.mjs', 'slack-agents/utils/dmIntake.js', 'slack-agents/utils/dm.js', 'slack-agents/engine/directiveScan.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('discoverDMChannels')), 'symbol discoverDMChannels not found in any cited module'); });
test('implementation symbol mergeScanChannels present in a cited module', () => { assert.ok(['tests/harness/US-FW-067.test-harness.mjs', 'slack-agents/utils/dmIntake.js', 'slack-agents/utils/dm.js', 'slack-agents/engine/directiveScan.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('mergeScanChannels')), 'symbol mergeScanChannels not found in any cited module'); });
test('implementation symbol routeDMMessage present in a cited module', () => { assert.ok(['tests/harness/US-FW-067.test-harness.mjs', 'slack-agents/utils/dmIntake.js', 'slack-agents/utils/dm.js', 'slack-agents/engine/directiveScan.js', 'slack-agents/engine/directivePoll.js'].some((m) => read(m).includes('routeDMMessage')), 'symbol routeDMMessage not found in any cited module'); });
