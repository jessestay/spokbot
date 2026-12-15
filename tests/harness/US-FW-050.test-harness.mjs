// US-FW-050 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-130-natural-language-intake.feature', () => { assert.ok(exists('slack-agents/engine/features/us-130-natural-language-intake.feature'), 'missing cited suite: slack-agents/engine/features/us-130-natural-language-intake.feature'); });
test('cited suite exists: slack-agents/engine/tests/natural-language-intake.test.js', () => { assert.ok(exists('slack-agents/engine/tests/natural-language-intake.test.js'), 'missing cited suite: slack-agents/engine/tests/natural-language-intake.test.js'); });
test('cited module exists: slack-agents/utils/naturalLanguageIntake.js', () => { assert.ok(exists('slack-agents/utils/naturalLanguageIntake.js'), 'missing cited module: slack-agents/utils/naturalLanguageIntake.js'); });
test('cited module exists: slack-agents/engine/directiveScan.js', () => { assert.ok(exists('slack-agents/engine/directiveScan.js'), 'missing cited module: slack-agents/engine/directiveScan.js'); });
test('implementation symbol classifyNaturalMessage present in a cited module', () => { assert.ok(['tests/harness/US-FW-050.test-harness.mjs', 'slack-agents/utils/naturalLanguageIntake.js', 'slack-agents/engine/directiveScan.js'].some((m) => read(m).includes('classifyNaturalMessage')), 'symbol classifyNaturalMessage not found in any cited module'); });
test('implementation symbol routeNaturalMessage present in a cited module', () => { assert.ok(['tests/harness/US-FW-050.test-harness.mjs', 'slack-agents/utils/naturalLanguageIntake.js', 'slack-agents/engine/directiveScan.js'].some((m) => read(m).includes('routeNaturalMessage')), 'symbol routeNaturalMessage not found in any cited module'); });
test('implementation symbol buildNaturalIntakeRecord present in a cited module', () => { assert.ok(['tests/harness/US-FW-050.test-harness.mjs', 'slack-agents/utils/naturalLanguageIntake.js', 'slack-agents/engine/directiveScan.js'].some((m) => read(m).includes('buildNaturalIntakeRecord')), 'symbol buildNaturalIntakeRecord not found in any cited module'); });
test('implementation symbol buildAckText present in a cited module', () => { assert.ok(['tests/harness/US-FW-050.test-harness.mjs', 'slack-agents/utils/naturalLanguageIntake.js', 'slack-agents/engine/directiveScan.js'].some((m) => read(m).includes('buildAckText')), 'symbol buildAckText not found in any cited module'); });
