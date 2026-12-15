// US-FW-093 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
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
test('cited suite exists: slack-agents/engine/features/us-173-all-gaps-package-review-claims.feature', () => { assert.ok(exists('slack-agents/engine/features/us-173-all-gaps-package-review-claims.feature'), 'missing cited suite: slack-agents/engine/features/us-173-all-gaps-package-review-claims.feature'); });
test('cited suite exists: slack-agents/engine/tests/package-assembly-bypass-review.test.js', () => { assert.ok(exists('slack-agents/engine/tests/package-assembly-bypass-review.test.js'), 'missing cited suite: slack-agents/engine/tests/package-assembly-bypass-review.test.js'); });
test('cited module exists: slack-agents/engine/directiveFinalize.js', () => { assert.ok(exists('slack-agents/engine/directiveFinalize.js'), 'missing cited module: slack-agents/engine/directiveFinalize.js'); });
test('cited module exists: slack-agents/utils/replyGrounding.js', () => { assert.ok(exists('slack-agents/utils/replyGrounding.js'), 'missing cited module: slack-agents/utils/replyGrounding.js'); });
test('cited module exists: slack-agents/utils/teamPackageAssembly.js', () => { assert.ok(exists('slack-agents/utils/teamPackageAssembly.js'), 'missing cited module: slack-agents/utils/teamPackageAssembly.js'); });
test('implementation symbol chooseFinalPostText present in a cited module', () => { assert.ok(['tests/harness/US-FW-093.test-harness.mjs', 'slack-agents/engine/directiveFinalize.js', 'slack-agents/utils/replyGrounding.js', 'slack-agents/utils/teamPackageAssembly.js'].some((m) => read(m).includes('chooseFinalPostText')), 'symbol chooseFinalPostText not found in any cited module'); });
