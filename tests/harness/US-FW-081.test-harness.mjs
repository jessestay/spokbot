// US-FW-081 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-161-team-package-assembly.feature', () => { assert.ok(exists('slack-agents/engine/features/us-161-team-package-assembly.feature'), 'missing cited suite: slack-agents/engine/features/us-161-team-package-assembly.feature'); });
test('cited suite exists: slack-agents/engine/tests/team-package-assembly.test.js', () => { assert.ok(exists('slack-agents/engine/tests/team-package-assembly.test.js'), 'missing cited suite: slack-agents/engine/tests/team-package-assembly.test.js'); });
test('cited module exists: slack-agents/utils/teamPackageAssembly.js', () => { assert.ok(exists('slack-agents/utils/teamPackageAssembly.js'), 'missing cited module: slack-agents/utils/teamPackageAssembly.js'); });
test('implementation symbol buildSubResultPost present in a cited module', () => { assert.ok(['tests/harness/US-FW-081.test-harness.mjs', 'slack-agents/utils/teamPackageAssembly.js'].some((m) => read(m).includes('buildSubResultPost')), 'symbol buildSubResultPost not found in any cited module'); });
test('implementation symbol isUsableSubResult present in a cited module', () => { assert.ok(['tests/harness/US-FW-081.test-harness.mjs', 'slack-agents/utils/teamPackageAssembly.js'].some((m) => read(m).includes('isUsableSubResult')), 'symbol isUsableSubResult not found in any cited module'); });
test('implementation symbol assembleTeamPackage present in a cited module', () => { assert.ok(['tests/harness/US-FW-081.test-harness.mjs', 'slack-agents/utils/teamPackageAssembly.js'].some((m) => read(m).includes('assembleTeamPackage')), 'symbol assembleTeamPackage not found in any cited module'); });
test('implementation symbol shouldClaimAsDirective present in a cited module', () => { assert.ok(['tests/harness/US-FW-081.test-harness.mjs', 'slack-agents/utils/teamPackageAssembly.js'].some((m) => read(m).includes('shouldClaimAsDirective')), 'symbol shouldClaimAsDirective not found in any cited module'); });
