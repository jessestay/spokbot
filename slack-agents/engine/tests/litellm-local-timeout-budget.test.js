/**
 * litellm local-attempt timeout budget (Gate 3 staging-latency fix, Dec 5, 2026).
 *
 * Root cause of the R-CEO-2 re-run 2 execution failure: the staging
 * local-first profile sets local_timeout_ms: 900000, so ONE attempt on a
 * local leg could burn 15 minutes, and the two-leg smart chain could burn
 * 30 minutes on a single model call — multiplied across a tool loop and
 * the proactivity sweep's delegations, cycles ran for hours and
 * directives died at the lifetime cap with no usable result. A config
 * value must not be able to create an unbounded attempt: the client
 * clamps the effective local attempt budget to MAX_LOCAL_ATTEMPT_MS.
 *
 * LT-a config above the cap -> attempt uses the cap, not the config.
 * LT-b config below the cap -> attempt uses the config unchanged.
 * LT-c cloud attempts still use model_timeout_ms (no clamp leak).
 * LT-d the exported helper returns min(config, cap) and handles unset.
 */
const fs0 = require('fs');
const os0 = require('os');
const path0 = require('path');
process.env.MACF_BREAKER_STATE_PATH = path0.join(
  fs0.mkdtempSync(path0.join(os0.tmpdir(), 'litellm-local-budget-')), 'circuit-breaker.json');

jest.mock('axios');
jest.mock('http-proxy-agent', () => ({ HttpProxyAgent: class HttpProxyAgent { constructor() {} } }));
jest.mock('https-proxy-agent', () => ({ HttpsProxyAgent: class HttpsProxyAgent { constructor() {} } }));

let mockSettings = { empty_response_retries: 0, model_timeout_ms: 60000, local_timeout_ms: 900000, log_routing: false };
jest.mock('../../utils/modelRouter', () => ({
  getFallbackChain: (tier) => (tier === 'smart' ? ['macf-local-smart', 'macf-local'] : []),
  loadConfig: () => ({ settings: mockSettings }),
}));

const axios = require('axios');
const litellm = require('../../utils/litellm');

process.env.LITELLM_BASE_URL = 'http://127.0.0.1:4001';
process.env.LITELLM_MASTER_KEY = 'sk-test';

function okResponse(text) {
  return { data: { choices: [{ message: { content: text, tool_calls: [] } }] } };
}

beforeEach(() => {
  require('../../utils/circuitBreaker').resetAll();
  axios.post.mockReset();
  axios.get.mockReset();
  axios.get.mockResolvedValue({ status: 200, data: {} });
  litellm._resetGatewayCache();
  if (litellm._resetServedRoutesCache) litellm._resetServedRoutesCache();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  mockSettings = { empty_response_retries: 0, model_timeout_ms: 60000, local_timeout_ms: 900000, log_routing: false };
});
afterEach(() => { console.log.mockRestore(); });

test('LT-a: local attempt timeout is capped even when config asks for 900000ms', async () => {
  axios.post.mockResolvedValue(okResponse('ok'));
  const r = await litellm.chatTurn({ userMessage: 'hi', model: 'smart' });
  expect(r.text).toBe('ok');
  expect(axios.post.mock.calls[0][1].model).toBe('macf-local-smart');
  expect(axios.post.mock.calls[0][2].timeout).toBe(litellm.MAX_LOCAL_ATTEMPT_MS);
  expect(litellm.MAX_LOCAL_ATTEMPT_MS).toBeLessThanOrEqual(300000);
});

test('LT-b: a local_timeout_ms below the cap is honored unchanged', async () => {
  mockSettings = { empty_response_retries: 0, model_timeout_ms: 60000, local_timeout_ms: 120000, log_routing: false };
  axios.post.mockResolvedValue(okResponse('ok'));
  await litellm.chatTurn({ userMessage: 'hi', model: 'smart' });
  expect(axios.post.mock.calls[0][2].timeout).toBe(120000);
});

test('LT-c: cloud attempts still use model_timeout_ms, not the local cap', async () => {
  mockSettings = { empty_response_retries: 0, model_timeout_ms: 45000, local_timeout_ms: 900000, log_routing: false };
  axios.post.mockResolvedValue(okResponse('ok'));
  await litellm.chatTurn({ userMessage: 'hi', model: 'macf-smart-paid' });
  expect(axios.post.mock.calls[0][2].timeout).toBe(45000);
});

test('LT-d: effectiveLocalTimeoutMs returns min(config, cap) and falls back when unset', () => {
  expect(typeof litellm.effectiveLocalTimeoutMs).toBe('function');
  expect(litellm.effectiveLocalTimeoutMs(900000, 60000)).toBe(litellm.MAX_LOCAL_ATTEMPT_MS);
  expect(litellm.effectiveLocalTimeoutMs(120000, 60000)).toBe(120000);
  expect(litellm.effectiveLocalTimeoutMs(null, 60000)).toBe(60000);
});
