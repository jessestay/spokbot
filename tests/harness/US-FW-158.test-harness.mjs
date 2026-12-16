// US-FW-158 rollout harness — runs the story's jest suite
// (slack-agents/engine/tests/package-leg-production-substance.test.js)
// and asserts it green. The jest suite is the criterion evidence:
// PS-a framing-only leg judging, PS-b recall_only, PS-c fabricated
// fetch failure strike + re-prompt through relay(), PS-d guards,
// PS-e evidence classification of contract-built leg tasks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const slackAgents = path.resolve(here, '..', '..', 'slack-agents');

test('US-FW-158 jest suite is green', { timeout: 300000 }, () => {
  const res = spawnSync(
    'npx',
    ['jest', 'engine/tests/package-leg-production-substance.test.js', '--runInBand', '--forceExit'],
    { cwd: slackAgents, encoding: 'utf8', timeout: 280000 }
  );
  assert.equal(
    res.status,
    0,
    `jest suite failed (status ${res.status}):\n${(res.stdout || '').slice(-2000)}\n${(res.stderr || '').slice(-2000)}`
  );
});
