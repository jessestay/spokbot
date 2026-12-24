// US-FW-204 — framework-level probe for the postiz-local crew tool.
//
// The tool's own suites live with the server (hands/servers/postiz-local/
// tests/, node:test, per the hands pattern). This probe is the framework
// root suite's handle on US-FW-204: it verifies the story's cited files
// exist and runs the tool's two offline suites (mocked client + stdio
// server) asserting they pass. The opt-in live suite is NOT run here —
// it needs POSTIZ_LOCAL_TOKEN and belongs to a deliberate live check.
//
// Run: node --test tests/postizLocalProbe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_DIR = path.join(ROOT, 'hands', 'servers', 'postiz-local');

const CITED = [
  'stories/US-FW-204-postiz-local-crew-tool.md',
  'hands/servers/postiz-local/features/us-fw-204-postiz-local-tool.feature',
  'hands/servers/postiz-local/tests/postizClient.test.js',
  'hands/servers/postiz-local/tests/postizServer.test.js',
  'hands/servers/postiz-local/tests/postizLive.test.js',
  'hands/servers/postiz-local/src/postizClient.js',
  'hands/servers/postiz-local/index.js',
];

test('US-FW-204: every cited story/test/implementation file exists', () => {
  for (const rel of CITED) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing: ${rel}`);
  }
});

test('US-FW-204: grants register postiz-local and grant it to the CMO role (AC12)', () => {
  const grants = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'hands', 'grants.example.json'), 'utf8'),
  );
  assert.ok(grants.servers['postiz-local'], 'postiz-local server registered in grants');
  assert.equal(
    grants.servers['postiz-local'].args[0],
    '$SPOKBOT_ROOT/hands/servers/postiz-local/index.js',
  );
  assert.ok(
    grants.roles.cmo.servers.includes('postiz-local'),
    'CMO (Social Media Agent) holds the postiz-local grant',
  );
});

test('US-FW-204: the tool offline suites pass (client + server)', () => {
  // Scrub the parent runner's NODE_TEST* context: a nested `node --test`
  // that inherits it reports through the parent's IPC channel instead of
  // its own stdout, and its grandchild spawns inherit the confusion.
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('NODE_TEST')) delete env[k];
  const out = execFileSync(
    process.execPath,
    [
      '--test',
      path.join(SERVER_DIR, 'tests', 'postizClient.test.js'),
      path.join(SERVER_DIR, 'tests', 'postizServer.test.js'),
    ],
    { cwd: ROOT, encoding: 'utf8', timeout: 60000, env },
  );
  assert.match(out, /fail 0/);
});
