// US-FW-139 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
// Every check names an upgrade-path artifact the story itself pins. All
// checks are RED by design until the instance upgrade/rollback module
// lands — as of Dec 15, 2026 it does not exist. Never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('upgrade module exists: slack-agents/utils/instanceUpgrade.js', () => { assert.ok(exists('slack-agents/utils/instanceUpgrade.js'), 'missing: no instance upgrade/rollback module exists in the tree'); });
test('upgrade suite exists: slack-agents/engine/tests/instance-upgrade.test.js', () => { assert.ok(exists('slack-agents/engine/tests/instance-upgrade.test.js'), 'missing: no automated upgrade/rollback suite exists in the tree'); });
