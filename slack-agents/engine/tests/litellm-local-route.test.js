/**
 * Phase 1 slice 1 / A3 — isLocalRoute classification (utils/litellm.js).
 *
 * Diagnosis (your_files/spokbot-directive-diagnosis-2026-11-21.md, sec.5):
 * chatTurn's local-route check matched only 'macf-local' and 'macf-cheap',
 * so 'macf-local-smart' — the primary local leg of the local-first
 * profile — was budgeted with the CLOUD attempt timeout instead of
 * settings.local_timeout_ms. At soak start that gave the slowest leg
 * 600s while macf-local got 150s (inverted); in the framework's example
 * local-first profile (60s cloud / 150s local) it would give qwen3:8b
 * 60 seconds — failure by construction.
 *
 * The classifier is exported from utils/litellm.js so this contract is
 * testable without a gateway: local legs are exactly the routes the
 * local-first profile serves from the on-box Ollama (macf-local,
 * macf-local-smart, macf-cheap); cloud chains (macf-smart-free,
 * macf-smart-paid, macf-best, raw provider ids) are not local.
 */
'use strict';

// http-proxy-agent v9 is ESM-only; Jest's CJS runtime cannot parse it.
// Same stubs as litellm-fallback.test.js — proxy behaviour is not what
// this classification test exercises.
jest.mock('axios');
jest.mock('http-proxy-agent', () => ({ HttpProxyAgent: class HttpProxyAgent { constructor() {} } }));
jest.mock('https-proxy-agent', () => ({ HttpsProxyAgent: class HttpsProxyAgent { constructor() {} } }));

const litellm = require('../../utils/litellm');

test('isLocalRoute is exported from utils/litellm', () => {
  expect(typeof litellm.isLocalRoute).toBe('function');
});

test.each(['macf-local', 'macf-local-smart', 'macf-cheap'])('%s is a local route', (name) => {
  expect(litellm.isLocalRoute(name)).toBe(true);
});

test.each(['macf-smart-free', 'macf-smart-paid', 'macf-best', 'macf-smart', 'openrouter/nvidia/nemotron-3.5-lightning:free'])('%s is NOT a local route', (name) => {
  expect(litellm.isLocalRoute(name)).toBe(false);
});

test('non-string / empty route names are not local', () => {
  expect(litellm.isLocalRoute(undefined)).toBe(false);
  expect(litellm.isLocalRoute('')).toBe(false);
});
