/**
 * directive-served-routes.test.js — Gate 1 Fix 4 (mini-soak 2026-11-21, 4/10):
 * route rotation names only served routes.
 *
 * Evidence (staging phase-3 poller log, Nov 21-22): the staging gateway
 * (litellm-staging.yaml, :4001) serves ONLY the local legs —
 * macf-local-smart, macf-local, macf-cheap — because the local-first proof
 * environment physically cannot serve a cloud token. But the active
 * local-first profile's smart rotation named macf-smart-free and
 * macf-smart-paid as well, so every rotation burned attempts on routes
 * the gateway answered 400 ("model not found"), and the final failure
 * message blamed those unserved routes instead of the local empties that
 * were the real story:
 *   "all models failed for 'smart' [macf-local-smart -> macf-local ->
 *    macf-smart-free -> macf-smart-paid]: macf-smart-free: Request failed
 *    with status code 400; macf-smart-paid: ... 400"
 *
 * Acceptance criteria:
 *   SR-a  filterChainToServedRoutes keeps only served ids, in chain order.
 *   SR-b  chatTurn against a gateway serving only local routes never
 *         POSTs an unserved route name; the served local leg answers.
 *   SR-c  when the served list cannot be learned (models endpoint down),
 *         the rotation is walked exactly as configured — no regression
 *         for gateways that do not expose a usable /v1/models list.
 *   SR-d  when the gateway serves NONE of the chain, chatTurn fails
 *         immediately with an error naming the unserved chain and makes
 *         zero chat POSTs (instead of burning an attempt per route on
 *         guaranteed 400s).
 */

// Breaker isolation, same rationale as litellm-fallback.test.js.
const fs0 = require('fs');
const os0 = require('os');
const path0 = require('path');
process.env.MACF_BREAKER_STATE_PATH = path0.join(
  fs0.mkdtempSync(path0.join(os0.tmpdir(), 'served-routes-')), 'circuit-breaker.json');

jest.mock('axios');
jest.mock('http-proxy-agent', () => ({ HttpProxyAgent: class HttpProxyAgent { constructor() {} } }));
jest.mock('https-proxy-agent', () => ({ HttpsProxyAgent: class HttpsProxyAgent { constructor() {} } }));
jest.mock('../../utils/modelRouter', () => ({
  // The local-first profile's chains, verbatim (config/models.local-first.example.yaml).
  getFallbackChain: (tier) => {
    if (tier === 'smart') return ['macf-local-smart', 'macf-local', 'macf-smart-free', 'macf-smart-paid'];
    if (tier === 'quick') return ['macf-cheap', 'openrouter/nvidia/nemotron-3.5-lightning:free', 'openrouter/liquid/lfm-2.5-2.6b:free'];
    if (tier === 'best') return ['macf-best'];
    return [];
  },
  loadConfig: () => ({
    settings: { empty_response_retries: 1, model_timeout_ms: 5000, local_timeout_ms: 5000, log_routing: false },
  }),
}));

const axios = require('axios');
const litellm = require('../../utils/litellm');

process.env.LITELLM_BASE_URL = 'http://127.0.0.1:4001';
process.env.LITELLM_MASTER_KEY = 'sk-test';

// The staging gateway's served set (litellm-staging.yaml model_list).
const STAGING_SERVED = ['macf-local-smart', 'macf-local', 'macf-cheap'];

function okResponse(text) {
  return { data: { choices: [{ message: { content: text, tool_calls: [] } }] } };
}
const modelsCalled = () => axios.post.mock.calls.map(c => c[1].model);

// axios.get serves both the /health preflight and the /v1/models probe:
// dispatch on URL. servedIds === null means the models probe fails.
function mockGateway(servedIds) {
  axios.get.mockImplementation(async (url) => {
    if (String(url).includes('/v1/models')) {
      if (servedIds === null) throw new Error('models endpoint unavailable');
      return { status: 200, data: { data: servedIds.map(id => ({ id })) } };
    }
    return { status: 200, data: {} }; // /health — gateway up
  });
}

beforeEach(() => {
  require('../../utils/circuitBreaker').resetAll();
  axios.post.mockReset();
  axios.get.mockReset();
  litellm._resetGatewayCache();
  if (typeof litellm._resetServedRoutesCache === 'function') litellm._resetServedRoutesCache();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { console.log.mockRestore(); });

describe('Gate 1 Fix 4 — route rotation names only served routes', () => {
  test('SR-a: filter keeps only served ids, preserving chain order', () => {
    const served = new Set(STAGING_SERVED);
    expect(litellm.filterChainToServedRoutes(
      ['macf-local-smart', 'macf-local', 'macf-smart-free', 'macf-smart-paid'], served))
      .toEqual(['macf-local-smart', 'macf-local']);
    expect(litellm.filterChainToServedRoutes(['macf-best'], served)).toEqual([]);
    // Unknown served set (null) -> chain untouched.
    expect(litellm.filterChainToServedRoutes(['macf-smart-paid'], null)).toEqual(['macf-smart-paid']);
  });

  test('SR-b: chatTurn never POSTs an unserved route; the served local leg answers', async () => {
    mockGateway(STAGING_SERVED);
    // Both local legs empty on round 1: pre-fix, the rotation then walked
    // on to macf-smart-free / macf-smart-paid and burned 400s (the exact
    // staging log line). Post-fix it rotates back to the served legs only.
    const emptyResponse = () => ({ data: { choices: [{ message: { content: '  ', tool_calls: [] } }] } });
    axios.post
      .mockResolvedValueOnce(emptyResponse())
      .mockResolvedValueOnce(emptyResponse())
      .mockResolvedValue(okResponse('local answer'));
    const r = await litellm.chatTurn({ userMessage: 'hi', model: 'smart' });
    expect(r.text).toBe('local answer');
    expect(modelsCalled()).toEqual(['macf-local-smart', 'macf-local', 'macf-local-smart']);
    expect(modelsCalled()).not.toContain('macf-smart-free');
    expect(modelsCalled()).not.toContain('macf-smart-paid');
  });

  test('SR-c: served list unlearnable -> rotation walked exactly as configured', async () => {
    mockGateway(null); // /v1/models fails, /health still OK
    axios.post
      .mockRejectedValueOnce(new Error('boom-local-smart'))
      .mockRejectedValueOnce(new Error('boom-local'))
      .mockResolvedValueOnce(okResponse('from-free'));
    const r = await litellm.chatTurn({ userMessage: 'hi', model: 'smart' });
    expect(r.text).toBe('from-free');
    expect(modelsCalled()).toEqual(['macf-local-smart', 'macf-local', 'macf-smart-free']);
  });

  test('SR-d: gateway serves none of the chain -> immediate clear failure, zero POSTs', async () => {
    mockGateway(STAGING_SERVED);
    axios.post.mockResolvedValue(okResponse('should never be called'));
    await expect(litellm.chatTurn({ userMessage: 'hi', model: 'best' }))
      .rejects.toThrow(/macf-best.*not served|not served.*macf-best/);
    expect(axios.post).not.toHaveBeenCalled();
  });
});
