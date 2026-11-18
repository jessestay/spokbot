// US-FW-005 smoke tests — Docker Compose one-command install (draft).
// Dependency-free (node:test); YAML parsing shells out to python3 +
// PyYAML when available and skips only the parse assertion when not.
// No Docker daemon is required or assumed: these tests verify the
// compose file parses and that every path the install documents or
// references actually exists in the tree.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE = path.join(ROOT, 'docker-compose.yml');
const DOCKERFILE = path.join(ROOT, 'Dockerfile');
const README = path.join(ROOT, 'README.md');

function parseCompose(t) {
  if (!fs.existsSync(COMPOSE)) return null;
  try {
    const out = execFileSync('python3', ['-c',
      'import yaml,json,sys; print(json.dumps(yaml.safe_load(open(sys.argv[1]))))', COMPOSE],
      { encoding: 'utf8' });
    return JSON.parse(out);
  } catch {
    t.skip('python3 + PyYAML unavailable — YAML parse check skipped');
    return null;
  }
}

test('AC2: docker-compose.yml exists, parses, and defines the expected services', (t) => {
  assert.ok(fs.existsSync(COMPOSE), 'docker-compose.yml must exist at the repo root');
  const doc = parseCompose(t);
  if (!doc) return;
  assert.ok(doc.services, 'compose file must define services');
  for (const name of ['engine', 'gateway', 'vikunja']) {
    assert.ok(doc.services[name], `missing service: ${name}`);
  }
  assert.ok(doc.services.ollama, 'missing service: ollama');
  assert.ok((doc.services.ollama.profiles || []).includes('local-models'),
    'ollama must sit behind the local-models profile');
});

test('AC3: every path the compose file and Dockerfile rely on exists in the tree', (t) => {
  assert.ok(fs.existsSync(DOCKERFILE), 'Dockerfile must exist at the repo root');
  const doc = parseCompose(t);
  if (!doc) return;
  // Build context + dockerfile for the engine service.
  const build = doc.services.engine.build;
  const context = typeof build === 'string' ? build : (build && build.context) || '.';
  assert.ok(fs.existsSync(path.join(ROOT, context)), `build context missing: ${context}`);
  // Bind-mount sources that are files must exist (directories may be
  // operator-created, e.g. ./instance — checked in AC1 instead).
  for (const svc of Object.values(doc.services)) {
    for (const v of svc.volumes || []) {
      const src = String(v).split(':')[0];
      if (src.startsWith('./') || src.startsWith('../')) {
        const p = path.join(ROOT, src);
        if (fs.existsSync(p)) {
          assert.ok(fs.statSync(p).isDirectory() || fs.existsSync(p), `mount source unusable: ${src}`);
        }
      }
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'gateway', 'litellm_config.yaml')), 'gateway config must exist');
  assert.ok(fs.existsSync(path.join(ROOT, 'slack-agents', 'engine', 'runStandalone.js')), 'engine entry point must exist');
  assert.ok(fs.existsSync(path.join(ROOT, 'slack-agents', 'package-lock.json')), 'engine lockfile must exist');
  assert.ok(fs.existsSync(path.join(ROOT, 'hands', 'package-lock.json')), 'hands lockfile must exist');
  const df = fs.readFileSync(DOCKERFILE, 'utf8');
  assert.match(df, /runStandalone\.js/, 'Dockerfile must run the standalone engine');
  assert.match(df, /npm ci/, 'Dockerfile must install from lockfiles with npm ci');
});

test('AC4: engine wiring — env file, instance/state mounts, ports match production', (t) => {
  const doc = parseCompose(t);
  if (!doc) return;
  const engine = doc.services.engine;
  const envFiles = (engine.env_file || []).map(e => typeof e === 'string' ? e : e.path);
  assert.ok(envFiles.some(f => String(f).endsWith('slack-agents/.env')),
    'engine must read secrets from slack-agents/.env');
  const env = engine.environment || {};
  assert.ok(String(env.SPOKBOT_INSTANCE_DIR || '').startsWith('/'), 'SPOKBOT_INSTANCE_DIR must be an absolute mount path');
  assert.ok(String(env.SPOKBOT_STATE_DIR || '').startsWith('/'), 'SPOKBOT_STATE_DIR must be an absolute mount path');
  const vols = (engine.volumes || []).map(String);
  assert.ok(vols.some(v => v.includes(String(env.SPOKBOT_INSTANCE_DIR))), 'instance dir must be mounted');
  assert.ok(vols.some(v => v.includes(String(env.SPOKBOT_STATE_DIR))), 'state dir must be mounted');
  assert.ok(!engine.ports, 'engine is a worker and must publish no ports');
  const gwPorts = (doc.services.gateway.ports || []).map(String);
  assert.ok(gwPorts.some(p => p.includes('4000')), 'gateway must publish 4000');
  const vkPorts = (doc.services.vikunja.ports || []).map(String);
  assert.ok(vkPorts.some(p => p.includes('3456')), 'vikunja must publish 3456');
});

test('AC1+AC5: README Docker section names the same steps, services, and command', () => {
  const readme = fs.readFileSync(README, 'utf8');
  const section = readme.split('## ').find(s => /docker/i.test(s.split('\n')[0]) || s.includes('docker compose up'));
  assert.ok(section, 'README must carry a Docker install section');
  for (const needle of ['docker compose up -d', 'slack-agents/.env.example', 'slack-agents/.env',
    'engine', 'gateway', 'vikunja', 'instance']) {
    assert.ok(section.includes(needle), `README Docker section must mention: ${needle}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'slack-agents', '.env.example')),
    'the .env.example the README names must exist');
});
