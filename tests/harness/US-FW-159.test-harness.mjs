// US-FW-159 rollout harness — runs the story's jest suite
// (slack-agents/engine/tests/package-leg-instruction-echo.test.js)
// and asserts it green. The jest suite is the criterion evidence:
// IE-a the re-run 35 instruction-echo artifact judged at leg
// completion, IE-b relay strike + one re-prompt, IE-c second echo
// fails the leg with the reason recorded, IE-d guards (quoted
// instruction line in a genuine draft, partial echo, no-corpus,
// US-FW-158 verdicts unchanged).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const slackAgents = path.resolve(here, '..', '..', 'slack-agents');

test('US-FW-159 jest suite is green', { timeout: 300000 }, () => {
  const res = spawnSync(
    'npx',
    ['jest', 'engine/tests/package-leg-instruction-echo.test.js', '--runInBand', '--forceExit'],
    { cwd: slackAgents, encoding: 'utf8', timeout: 280000 }
  );
  assert.equal(
    res.status,
    0,
    `jest suite failed (status ${res.status}):\n${(res.stdout || '').slice(-2000)}\n${(res.stderr || '').slice(-2000)}`
  );
});
