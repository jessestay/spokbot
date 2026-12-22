// engine/tests/model-route-boundary.test.js — US-FW-184 (registry US-239).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the boundary check lands
// in the model router. Contract pinned:
//
//  - classifyRoute(routeConfig, { allowlist }) -> 'local' | 'cloud'.
//    An endpoint not on the operator allowlist classifies as 'cloud'.
//  - checkRouteBoundary({ role, fromRoute, toRoute, policy })
//    -> { allowed, reason? }. Same-class and toward-local moves allowed;
//    local -> cloud only when the role's operator policy permits cloud;
//    every crossing is logged by the caller with both routes + reason.

'use strict';

const { classifyRoute, checkRouteBoundary } = require('../../utils/modelRouteBoundary');

const ALLOWLIST = [
  { endpoint: 'http://127.0.0.1:11434', class: 'local' },
  { endpoint: 'https://api.example-cloud.com', class: 'cloud' },
];

describe('US-FW-184 model-route data boundary', () => {
  test('MR-a: a local-only role is never fallen back to a cloud route', () => {
    const r = checkRouteBoundary({ role: 'cro',
      fromRoute: { endpoint: 'http://127.0.0.1:11434' },
      toRoute: { endpoint: 'https://api.example-cloud.com' },
      policy: { cro: { cloudAllowed: false } } }, { allowlist: ALLOWLIST });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/boundary|local/i);
  });

  test('MR-b: a cloud-permitted role may cross, and the crossing is recorded', () => {
    const r = checkRouteBoundary({ role: 'ceo',
      fromRoute: { endpoint: 'http://127.0.0.1:11434' },
      toRoute: { endpoint: 'https://api.example-cloud.com' },
      policy: { ceo: { cloudAllowed: true } } }, { allowlist: ALLOWLIST });
    expect(r.allowed).toBe(true);
    expect(r.crossing).toBe(true);
  });

  test('MR-c: an unlisted endpoint classifies as cloud and untrusted', () => {
    expect(classifyRoute({ endpoint: 'https://mystery.example.net' }, { allowlist: ALLOWLIST })).toBe('cloud');
    expect(classifyRoute({ endpoint: 'http://127.0.0.1:11434' }, { allowlist: ALLOWLIST })).toBe('local');
  });

  test('MR-d: a cloud-to-local move is always allowed', () => {
    const r = checkRouteBoundary({ role: 'cro',
      fromRoute: { endpoint: 'https://api.example-cloud.com' },
      toRoute: { endpoint: 'http://127.0.0.1:11434' },
      policy: { cro: { cloudAllowed: false } } }, { allowlist: ALLOWLIST });
    expect(r.allowed).toBe(true);
  });

  test('MR-e: a same-class move is allowed without a crossing record', () => {
    const r = checkRouteBoundary({ role: 'cro',
      fromRoute: { endpoint: 'http://127.0.0.1:11434' },
      toRoute: { endpoint: 'http://127.0.0.1:11434' },
      policy: { cro: { cloudAllowed: false } } }, { allowlist: ALLOWLIST });
    expect(r.allowed).toBe(true);
    expect(r.crossing).toBe(false);
  });

  test('MR-f: boundary policy wins over a conflicting model choice', () => {
    const r = checkRouteBoundary({ role: 'cro',
      fromRoute: null,
      toRoute: { endpoint: 'https://api.example-cloud.com', configuredAsRoleModel: true },
      policy: { cro: { cloudAllowed: false } } }, { allowlist: ALLOWLIST });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/policy|boundary/i);
  });

  test('MR-g: a run that never crosses reports the boundary held', () => {
    const r = checkRouteBoundary({ role: 'cro',
      fromRoute: { endpoint: 'http://127.0.0.1:11434' },
      toRoute: { endpoint: 'http://127.0.0.1:11434' },
      policy: { cro: { cloudAllowed: false } } }, { allowlist: ALLOWLIST });
    expect(r.boundaryHeld).toBe(true);
  });
});
