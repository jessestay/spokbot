/**
 * Phase 1 slice 1 / A2 — timeout budget invariant.
 *
 * Diagnosis (your_files/spokbot-directive-diagnosis-2026-11-21.md, sec.4):
 * the soak's budgets were incoherent in both directions — the work
 * engine's 600s envelope was shorter than a single 1,500s local leg
 * (board tasks #82/#122/#656 were guaranteed envelope timeouts), the
 * poller's 300s workflow cap killed v1's first attempt mid-generation,
 * and one call's rotation worst case (4 legs x 1,500s = 6,000s) exceeded
 * every envelope. Nobody had ever computed the numbers against each
 * other.
 *
 * The invariant pinned here, for EVERY model profile the framework
 * ships (config/models.yaml and config/models.local-first.example.yaml):
 *
 *   worstCaseRotationTotal(profile) = max over tiers of
 *       (empty_response_retries + 1) x sum of per-leg budgets in the tier
 *   leg budget = settings.local_timeout_ms for local routes (per
 *       utils/litellm isLocalRoute), else settings.model_timeout_ms;
 *       a missing local_timeout_ms falls back to model_timeout_ms,
 *       exactly as utils/litellm routerSettings() does at runtime.
 *
 *   (a) every envelope — poller inline default, poller workflow cap,
 *       work-engine EXECUTION_TIMEOUT_MS — is STRICTLY GREATER than
 *       the worst-case rotation total of every profile;
 *   (b) no single leg budget exceeds any envelope.
 *
 * chatTurn can really burn the full rotation total: rounds =
 * empty_response_retries + 1 over the chain, and an attempt that
 * returns empty just under its budget is re-attempted next round
 * (errored legs are marked down, empty legs are not). Envelopes are
 * caps, not targets — but a cap below one call's worst case is a
 * guaranteed kill, which is what the soak demonstrated.
 *
 * Values after the slice-1 fix (see config comments for derivations):
 * local legs 600,000ms (from measured qwen3:8b latency: ~70s cold load
 * + ~290s prompt eval of the ~4,500-token directive payload at
 * 15.6 tok/s + ~1,250 tokens of decode at 5.3 tok/s), cloud legs
 * 60,000ms, local-first profile retries 1 -> worst rotation total
 * 2,640,000ms (smart tier); production profile worst 540,000ms
 * (quick tier). All three envelopes: 3,600,000ms.
 *
 * Slice-2 recalibration (Nov 21, 2026, live battery evidence): the
 * real agent payload measured 8,194 tokens in the Ollama journal —
 * nearly double the fixture slice 1 calibrated to — and prompt eval
 * on the shared 4-core box ran 10.5-17.5 tok/s, so one turn's
 * evaluation alone costs 470-780s and the 600s leg timed out live.
 * Local legs are now 900,000ms -> worst rotation total 3,840,000ms
 * (smart tier); all three envelopes: 5,400,000ms. The invariant
 * itself is unchanged; the measurements it is calibrated to are.
 */
'use strict';

// The work-engine envelope default must be what this test measures —
// an operator env override is a deployment choice, not the framework
// default under contract.
delete process.env.MACF_EXECUTION_TIMEOUT_MS;

// http-proxy-agent v9 is ESM-only; Jest's CJS runtime cannot parse it
// (same stubs as litellm-fallback.test.js — needed to load utils/litellm).
jest.mock('axios');
jest.mock('http-proxy-agent', () => ({ HttpProxyAgent: class HttpProxyAgent { constructor() {} } }));
jest.mock('https-proxy-agent', () => ({ HttpsProxyAgent: class HttpsProxyAgent { constructor() {} } }));

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const { isLocalRoute } = require('../../utils/litellm');
const directivePoll = require('../directivePoll');
const workEngine = require('../workEngine');

const CONFIG_DIR = path.join(__dirname, '..', '..', 'config');
const PROFILES = ['models.yaml', 'models.local-first.example.yaml']
  .map((f) => ({ name: f, cfg: yaml.load(fs.readFileSync(path.join(CONFIG_DIR, f), 'utf8')) }));

function legBudgetMs(cfg, id) {
  const s = cfg.settings || {};
  const modelMs = Number.isInteger(s.model_timeout_ms) ? s.model_timeout_ms : 60000;
  if (isLocalRoute(id)) {
    return Number.isInteger(s.local_timeout_ms) ? s.local_timeout_ms : modelMs;
  }
  return modelMs;
}

function worstCaseRotationTotalMs(cfg) {
  const s = cfg.settings || {};
  const retries = Number.isInteger(s.empty_response_retries) ? s.empty_response_retries : 2;
  let worst = 0;
  for (const chain of Object.values(cfg.tiers || {})) {
    const sum = chain.reduce((acc, leg) => acc + legBudgetMs(cfg, leg.id), 0);
    worst = Math.max(worst, (retries + 1) * sum);
  }
  return worst;
}

function maxLegBudgetMs(cfg) {
  let max = 0;
  for (const chain of Object.values(cfg.tiers || {})) {
    for (const leg of chain) max = Math.max(max, legBudgetMs(cfg, leg.id));
  }
  return max;
}

const ENVELOPES = () => ({
  'poller inline (directivePoll DEFAULT_INLINE_TIMEOUT_MS)': directivePoll.DEFAULT_INLINE_TIMEOUT_MS,
  'poller workflow cap (directivePoll DEFAULT_WORKFLOW_TIMEOUT_MS)': directivePoll.DEFAULT_WORKFLOW_TIMEOUT_MS,
  'work-engine envelope (workEngine EXECUTION_TIMEOUT_MS)': workEngine.EXECUTION_TIMEOUT_MS,
});

test('envelope defaults are exported as numbers', () => {
  for (const v of Object.values(ENVELOPES())) {
    expect(typeof v).toBe('number');
    expect(Number.isFinite(v) && v > 0).toBe(true);
  }
});

for (const { name, cfg } of PROFILES) {
  test(`${name}: every envelope strictly exceeds the worst-case rotation total`, () => {
    const worst = worstCaseRotationTotalMs(cfg);
    for (const [label, env] of Object.entries(ENVELOPES())) {
      if (!(env > worst)) {
        throw new Error(`${label} = ${env}ms must be > worst-case rotation total ${worst}ms for profile ${name}`);
      }
    }
  });

  test(`${name}: no single leg budget exceeds any envelope`, () => {
    const maxLeg = maxLegBudgetMs(cfg);
    for (const [label, env] of Object.entries(ENVELOPES())) {
      if (!(maxLeg < env)) {
        throw new Error(`max leg budget ${maxLeg}ms (profile ${name}) must be < ${label} = ${env}ms`);
      }
    }
  });
}
