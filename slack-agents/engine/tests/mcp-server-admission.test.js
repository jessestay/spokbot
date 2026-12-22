// engine/tests/mcp-server-admission.test.js — US-FW-182 (registry US-237).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the admission check lands
// in the MCP client build path. Contract pinned:
//
//  - checkServerAdmission(serverName, config, registry)
//    -> { admitted: true } only when the server is in the operator's
//    admission registry with a pin (package name + exact version, or URL
//    origin) matching the config AND the installed state, with an
//    approval record present.
//  - A grants entry alone never admits. Version drift, origin drift, and
//    post-admission file changes all refuse at the next client build.

'use strict';

const { checkServerAdmission } = require('../../utils/mcpAdmission');

const REGISTRY = {
  'desktop-commander': { source: 'npm:@wonderwhy-er/desktop-commander', version: '1.2.3', approvedBy: 'operator', approvedAt: '2026-12-01' },
  'status-feed': { source: 'https://mcp.example.com', approvedBy: 'operator', approvedAt: '2026-12-01' },
};

describe('US-FW-182 MCP server admission', () => {
  test('MA-a: an admitted server with a matching pin connects', () => {
    const r = checkServerAdmission('desktop-commander',
      { command: 'desktop-commander', installedVersion: '1.2.3', integrityOk: true }, REGISTRY);
    expect(r.admitted).toBe(true);
  });

  test('MA-b: a server in grants but absent from the registry is refused', () => {
    const r = checkServerAdmission('unknown-server', { command: 'unknown-server' }, REGISTRY);
    expect(r.admitted).toBe(false);
    expect(r.reason).toMatch(/registry|admission/i);
  });

  test('MA-c: version drift from the pin is refused', () => {
    const r = checkServerAdmission('desktop-commander',
      { command: 'desktop-commander', installedVersion: '9.9.9', integrityOk: true }, REGISTRY);
    expect(r.admitted).toBe(false);
    expect(r.reason).toMatch(/version/i);
  });

  test('MA-d: a repointed URL origin is refused', () => {
    const r = checkServerAdmission('status-feed',
      { url: 'https://evil.example.net/mcp' }, REGISTRY);
    expect(r.admitted).toBe(false);
    expect(r.reason).toMatch(/origin/i);
  });

  test('MA-e: post-admission tampering fails the next integrity check', () => {
    const r = checkServerAdmission('desktop-commander',
      { command: 'desktop-commander', installedVersion: '1.2.3', integrityOk: false }, REGISTRY);
    expect(r.admitted).toBe(false);
  });

  test('MA-f: one refused server does not poison admitted servers beside it', () => {
    const bad = checkServerAdmission('unknown-server', { command: 'x' }, REGISTRY);
    const good = checkServerAdmission('status-feed', { url: 'https://mcp.example.com/feed' }, REGISTRY);
    expect(bad.admitted).toBe(false);
    expect(good.admitted).toBe(true);
  });

  test('MA-g: an admission record without an approver does not admit', () => {
    const reg = { 'x': { source: 'npm:x', version: '1.0.0' } };
    const r = checkServerAdmission('x', { command: 'x', installedVersion: '1.0.0', integrityOk: true }, reg);
    expect(r.admitted).toBe(false);
  });
});
