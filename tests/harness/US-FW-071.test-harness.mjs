// US-FW-071 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-151-proactivity-sweep-scheduled.feature', () => { assert.ok(exists('slack-agents/engine/features/us-151-proactivity-sweep-scheduled.feature'), 'missing cited suite: slack-agents/engine/features/us-151-proactivity-sweep-scheduled.feature'); });
test('cited suite exists: slack-agents/engine/tests/proactivity-schedule.test.js', () => { assert.ok(exists('slack-agents/engine/tests/proactivity-schedule.test.js'), 'missing cited suite: slack-agents/engine/tests/proactivity-schedule.test.js'); });
test('cited module exists: slack-agents/utils/proactivitySchedule.js', () => { assert.ok(exists('slack-agents/utils/proactivitySchedule.js'), 'missing cited module: slack-agents/utils/proactivitySchedule.js'); });
test('cited module exists: slack-agents/engine/proactivitySweep.js', () => { assert.ok(exists('slack-agents/engine/proactivitySweep.js'), 'missing cited module: slack-agents/engine/proactivitySweep.js'); });
test('implementation symbol buildSweepScheduleEntry present in a cited module', () => { assert.ok(['tests/harness/US-FW-071.test-harness.mjs', 'slack-agents/utils/proactivitySchedule.js', 'slack-agents/engine/proactivitySweep.js'].some((m) => read(m).includes('buildSweepScheduleEntry')), 'symbol buildSweepScheduleEntry not found in any cited module'); });
test('implementation symbol findScheduleGaps present in a cited module', () => { assert.ok(['tests/harness/US-FW-071.test-harness.mjs', 'slack-agents/utils/proactivitySchedule.js', 'slack-agents/engine/proactivitySweep.js'].some((m) => read(m).includes('findScheduleGaps')), 'symbol findScheduleGaps not found in any cited module'); });
test('implementation symbol isSweepDue present in a cited module', () => { assert.ok(['tests/harness/US-FW-071.test-harness.mjs', 'slack-agents/utils/proactivitySchedule.js', 'slack-agents/engine/proactivitySweep.js'].some((m) => read(m).includes('isSweepDue')), 'symbol isSweepDue not found in any cited module'); });
test('implementation symbol buildTimerSpec present in a cited module', () => { assert.ok(['tests/harness/US-FW-071.test-harness.mjs', 'slack-agents/utils/proactivitySchedule.js', 'slack-agents/engine/proactivitySweep.js'].some((m) => read(m).includes('buildTimerSpec')), 'symbol buildTimerSpec not found in any cited module'); });
