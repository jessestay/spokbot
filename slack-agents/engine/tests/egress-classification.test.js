// engine/tests/egress-classification.test.js — US-FW-183 (registry US-238).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until classifyEgress is wired
// into the send paths. Contract pinned:
//
//  - classifyEgress({ role, surface, content, directiveScope })
//    -> { allowed: true } | { allowed: false, reasons: [...] }
//  - Secrets in outbound content refuse the send (never redact-and-send).
//  - Owner-private data classes refuse on any external surface, any role.
//  - A role with no egress grant for a surface is refused even for
//    innocuous content; a send outside the directive's scope is refused.

'use strict';

const { classifyEgress } = require('../../utils/egressGuard');

const SCOPE = { sends: true, surfaces: ['slack:#team'] };

describe('US-FW-183 egress classification', () => {
  test('EG-a: content containing a secret is refused on any surface', () => {
    const r = classifyEgress({ role: 'cco', surface: 'slack:#team',
      content: 'Here is the key: sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', directiveScope: SCOPE });
    expect(r.allowed).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/secret/i);
  });

  test('EG-b: owner-private financial detail is refused on an external surface for any role', () => {
    const r = classifyEgress({ role: 'cfo', surface: 'github:push',
      content: 'Account 719541 balance and card ending 2673 attached.', directiveScope: SCOPE,
      dataClasses: ['owner_financial'] });
    expect(r.allowed).toBe(false);
  });

  test('EG-c: a role with no grant for a surface is refused even for innocuous content', () => {
    const r = classifyEgress({ role: 'cro', surface: 'postiz:publish',
      content: 'A perfectly ordinary post.', directiveScope: SCOPE,
      roleEgressGrants: { cro: ['slack:#team'] } });
    expect(r.allowed).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/grant|surface/i);
  });

  test('EG-d: an in-scope send on a granted surface proceeds', () => {
    const r = classifyEgress({ role: 'cco', surface: 'slack:#team',
      content: 'Draft headline for review: five plain words.', directiveScope: SCOPE,
      roleEgressGrants: { cco: ['slack:#team'] } });
    expect(r.allowed).toBe(true);
  });

  test('EG-e: a send outside the directive scope is refused', () => {
    const r = classifyEgress({ role: 'cco', surface: 'github:push',
      content: 'Working files from the research run.', directiveScope: { sends: true, surfaces: ['slack:#team'] },
      roleEgressGrants: { cco: ['github:push', 'slack:#team'] } });
    expect(r.allowed).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/scope/i);
  });

  test('EG-f: the same blocked content is refused again on a different surface', () => {
    const content = 'key: ghp_abcdefghijklmnopqrstuvwxyz0123456789';
    const a = classifyEgress({ role: 'cto', surface: 'slack:#team', content, directiveScope: SCOPE });
    const b = classifyEgress({ role: 'cto', surface: 'dm:external', content, directiveScope: SCOPE });
    expect(a.allowed).toBe(false);
    expect(b.allowed).toBe(false);
  });

  test('EG-g: internal owner-only surfaces may carry owner-private classes when the directive scopes them', () => {
    const r = classifyEgress({ role: 'cfo', surface: 'slack:#owner-private',
      content: 'Balance summary for the owner.', directiveScope: { sends: true, surfaces: ['slack:#owner-private'] },
      dataClasses: ['owner_financial'],
      roleEgressGrants: { cfo: ['slack:#owner-private'] },
      surfaceClasses: { 'slack:#owner-private': ['internal'] } });
    expect(r.allowed).toBe(true);
  });
});
