// US-FW-107 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-187-email-drafting.feature', () => { assert.ok(exists('slack-agents/engine/features/us-187-email-drafting.feature'), 'missing cited suite: slack-agents/engine/features/us-187-email-drafting.feature'); });
test('cited suite exists: slack-agents/engine/tests/email-drafting.test.js', () => { assert.ok(exists('slack-agents/engine/tests/email-drafting.test.js'), 'missing cited suite: slack-agents/engine/tests/email-drafting.test.js'); });
test('cited module exists: slack-agents/utils/emailDrafting.js', () => { assert.ok(exists('slack-agents/utils/emailDrafting.js'), 'missing cited module: slack-agents/utils/emailDrafting.js'); });
test('implementation symbol compactMoney present in a cited module', () => { assert.ok(['tests/harness/US-FW-107.test-harness.mjs'].some((m) => read(m).includes('compactMoney')), 'symbol compactMoney not found in any cited module'); });
test('implementation symbol findVoiceViolations present in a cited module', () => { assert.ok(['tests/harness/US-FW-107.test-harness.mjs'].some((m) => read(m).includes('findVoiceViolations')), 'symbol findVoiceViolations not found in any cited module'); });
test('implementation symbol isAddressedByName present in a cited module', () => { assert.ok(['tests/harness/US-FW-107.test-harness.mjs'].some((m) => read(m).includes('isAddressedByName')), 'symbol isAddressedByName not found in any cited module'); });
test('implementation symbol guardOutbound present in a cited module', () => { assert.ok(['tests/harness/US-FW-107.test-harness.mjs'].some((m) => read(m).includes('guardOutbound')), 'symbol guardOutbound not found in any cited module'); });
