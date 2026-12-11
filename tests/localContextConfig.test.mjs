// Phase 1 slice 1 / A1 (config half) — local-leg context contracts.
//
// The Nov 19-20 soak diagnosis (your_files/spokbot-directive-diagnosis-
// 2026-11-21.md, section 2) proved the directive payload the engine
// builds (CTO system prompt 2,795 tok + 17 native tool defs ~1,500 tok
// + user text) totals ~4,350-4,500 tokens, while every Ollama runner in
// the soak launched with the default `-c 4096` — the payload could not
// fit before a single tool result existed, and with tools attached the
// model evaluated only 2,050 of ~4,457 tokens sent. Zero tool calls in
// 28 hours followed from that.
//
// The fix at the framework layer is configuration, in the two places
// the framework itself controls:
//   1. gateway/litellm_config.yaml — every Ollama-backed deployment
//      must carry litellm_params.num_ctx >= 16384 (LiteLLM forwards
//      num_ctx to Ollama as a request option; 16384 fits the measured
//      ~4.5k directive payload plus multi-round tool results with
//      headroom — see the live half of this contract in
//      tests/localContextLive.test.mjs).
//   2. docker-compose.yml — the framework's own Ollama service must
//      set OLLAMA_CONTEXT_LENGTH >= 16384 so a compose-deployed
//      runner does not silently default to 4096 either.
// Deployments fronted by LM Studio (openai/ via LOCAL_DESK_URL) are
// out of scope: num_ctx is an Ollama option; LM Studio's context is
// set in LM Studio itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const saRequire = createRequire(path.join(ROOT, 'slack-agents', 'package.json'));
const yaml = saRequire('js-yaml');

const MIN_CTX = 16384;

const gw = yaml.load(fs.readFileSync(path.join(ROOT, 'gateway', 'litellm_config.yaml'), 'utf8'));
const ollamaDeps = gw.model_list.filter((d) => {
  const m = String(d.litellm_params?.model || '');
  return m.startsWith('ollama/') || m.startsWith('ollama_chat/');
});

test('gateway config has Ollama-backed deployments to pin (sanity)', () => {
  assert.ok(ollamaDeps.length > 0, 'expected at least one ollama/ deployment in gateway config');
});

test('every Ollama-backed gateway deployment sets num_ctx >= 16384', () => {
  for (const dep of ollamaDeps) {
    const n = Number(dep.litellm_params?.num_ctx);
    assert.ok(Number.isInteger(n) && n >= MIN_CTX,
      `${dep.model_name} (${dep.litellm_params.model}) must set litellm_params.num_ctx >= ${MIN_CTX}; got ${dep.litellm_params?.num_ctx}`);
  }
});

test('all Ollama-backed deployments agree on one num_ctx (the live test applies it)', () => {
  const vals = new Set(ollamaDeps.map((d) => Number(d.litellm_params?.num_ctx)));
  assert.equal(vals.size, 1, `expected a single num_ctx across Ollama deployments, got ${[...vals].join(', ')}`);
});

test('docker-compose Ollama service sets OLLAMA_CONTEXT_LENGTH >= 16384', () => {
  const dc = yaml.load(fs.readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8'));
  const env = dc.services?.ollama?.environment;
  assert.ok(env !== undefined, 'ollama service must declare environment (OLLAMA_CONTEXT_LENGTH)');
  let raw;
  if (Array.isArray(env)) {
    const line = env.find((e) => String(e).startsWith('OLLAMA_CONTEXT_LENGTH='));
    raw = line ? String(line).split('=')[1] : undefined;
  } else if (env && typeof env === 'object') {
    raw = env.OLLAMA_CONTEXT_LENGTH;
  }
  const n = Number(raw);
  assert.ok(Number.isInteger(n) && n >= MIN_CTX,
    `OLLAMA_CONTEXT_LENGTH must be >= ${MIN_CTX}; got ${raw}`);
});
