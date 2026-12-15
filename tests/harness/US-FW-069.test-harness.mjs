// US-FW-069 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-149-mcp-server-by-url.feature', () => { assert.ok(exists('slack-agents/engine/features/us-149-mcp-server-by-url.feature'), 'missing cited suite: slack-agents/engine/features/us-149-mcp-server-by-url.feature'); });
test('cited suite exists: slack-agents/engine/tests/mcp-server-by-url.test.js', () => { assert.ok(exists('slack-agents/engine/tests/mcp-server-by-url.test.js'), 'missing cited suite: slack-agents/engine/tests/mcp-server-by-url.test.js'); });
test('cited module exists: slack-agents/utils/mcpServerConfig.js', () => { assert.ok(exists('slack-agents/utils/mcpServerConfig.js'), 'missing cited module: slack-agents/utils/mcpServerConfig.js'); });
test('cited module exists: slack-agents/engine/mcpClient.js', () => { assert.ok(exists('slack-agents/engine/mcpClient.js'), 'missing cited module: slack-agents/engine/mcpClient.js'); });
test('implementation symbol classifyServerConfig present in a cited module', () => { assert.ok(['tests/harness/US-FW-069.test-harness.mjs', 'slack-agents/utils/mcpServerConfig.js', 'slack-agents/engine/mcpClient.js'].some((m) => read(m).includes('classifyServerConfig')), 'symbol classifyServerConfig not found in any cited module'); });
test('implementation symbol validateServerConfig present in a cited module', () => { assert.ok(['tests/harness/US-FW-069.test-harness.mjs', 'slack-agents/utils/mcpServerConfig.js', 'slack-agents/engine/mcpClient.js'].some((m) => read(m).includes('validateServerConfig')), 'symbol validateServerConfig not found in any cited module'); });
test('implementation symbol buildTransportSpec present in a cited module', () => { assert.ok(['tests/harness/US-FW-069.test-harness.mjs', 'slack-agents/utils/mcpServerConfig.js', 'slack-agents/engine/mcpClient.js'].some((m) => read(m).includes('buildTransportSpec')), 'symbol buildTransportSpec not found in any cited module'); });
test('implementation symbol validateServerConfigs present in a cited module', () => { assert.ok(['tests/harness/US-FW-069.test-harness.mjs', 'slack-agents/utils/mcpServerConfig.js', 'slack-agents/engine/mcpClient.js'].some((m) => read(m).includes('validateServerConfigs')), 'symbol validateServerConfigs not found in any cited module'); });
