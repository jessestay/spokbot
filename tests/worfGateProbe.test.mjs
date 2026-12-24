// US-FW-205/206/207/208 — framework-level probe for the Worf build.
//
// The suites live with their code (hands/servers/worf-gate/tests/,
// node:test; slack-agents/tests/, jest). This probe is the framework
// root suite's handle on the build: it verifies the cited files exist,
// the roster wiring is present (routing table, poller agent list,
// registry, module map), and runs the gate's fast offline suites
// (core + identity + server) asserting they pass. The client suites
// and the jest suites run in their own right — they are slower
// (process spawns, timeouts) and are cited in the stories.
//
// Run: node --test tests/worfGateProbe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const CITED = [
  'stories/US-FW-205-worf-roster-agent.md',
  'stories/US-FW-206-worf-private-data-gate.md',
  'stories/US-FW-207-gate-client-fail-closed-postiz-wiring.md',
  'stories/US-FW-208-gate-requester-identity.md',
  'slack-agents/agents/worf.js',
  'slack-agents/tests/worf-agent.test.js',
  'slack-agents/tests/worf-gate-client.test.js',
  'slack-agents/utils/worfGateClient.js',
  'hands/servers/worf-gate/index.js',
  'hands/servers/worf-gate/policy.json',
  'hands/servers/worf-gate/src/gateCore.js',
  'hands/servers/worf-gate/src/gateClient.js',
  'hands/servers/worf-gate/features/us-fw-206-worf-gate.feature',
  'hands/servers/worf-gate/tests/gateCore.test.js',
  'hands/servers/worf-gate/tests/gateServer.test.js',
  'hands/servers/worf-gate/tests/gateClient.test.js',
  'hands/servers/worf-gate/tests/gateIdentity.test.js',
  'hands/servers/postiz-local/tests/postizGateWiring.test.js',
];

test('Worf build: every cited story/test/implementation file exists', () => {
  for (const rel of CITED) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing: ${rel}`);
  }
});

test('US-FW-205: the roster wiring names Worf in every registry the poller and bot consult', () => {
  const config = read('slack-agents/config.js');
  assert.ok(config.includes("'worf':                    'worf'"), 'DELEGATION_TARGETS routes Worf');
  assert.ok(config.includes("id:       'worf'"), 'AGENTS registry carries the worf entry');
  assert.ok(
    config.includes('All private data in Spokbot should go through worf first'),
    'the charter carries Jesse\'s rule verbatim',
  );
  const poller = read('slack-agents/engine/directivePoll.js');
  assert.ok(/const AGENT_IDS = \[[^\]]*'worf'/.test(poller), 'poller AGENT_IDS includes worf');
  const bot = read('slack-agents/index.js');
  assert.ok(bot.includes("require('./agents/worf')"), 'interactive bot loads the worf module');
  assert.ok(bot.includes('worf,'), 'interactive bot module map includes worf');
});

test('US-FW-207: postiz-local startup consults the gate before serving', () => {
  const postiz = read('hands/servers/postiz-local/index.js');
  assert.ok(postiz.includes("require('../worf-gate/src/gateClient')"), 'postiz-local requires the gate client');
  assert.ok(postiz.includes('checkGate'), 'postiz-local runs the gate check at startup');
});

test('US-FW-206/208: the gate offline suites pass (core + identity + server)', () => {
  // Scrub the parent runner's NODE_TEST* context (see postizLocalProbe).
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('NODE_TEST')) delete env[k];
  const out = execFileSync(
    process.execPath,
    [
      '--test',
      'hands/servers/worf-gate/tests/gateCore.test.js',
      'hands/servers/worf-gate/tests/gateIdentity.test.js',
      'hands/servers/worf-gate/tests/gateServer.test.js',
    ],
    { cwd: ROOT, env, encoding: 'utf8', timeout: 120000 },
  );
  assert.ok(/pass 28/.test(out) || /fail 0/.test(out), `gate suites green:\n${out.slice(-500)}`);
});
