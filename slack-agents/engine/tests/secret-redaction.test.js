// engine/tests/secret-redaction.test.js — US-FW-181 (registry US-236).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until utils/secretRedaction.js
// lands and the boundary call sites use it. Contract pinned:
//
//  - redactSecrets(value, { knownSecrets }) -> the value with secret-shaped
//    spans and exact known-secret values replaced by named placeholders
//    ([redacted:api-key], [redacted:known-secret], ...). Recursive over
//    objects/arrays; never throws on odd input.
//  - scanForSecrets(value, { knownSecrets }) -> the kinds found, for
//    call sites that must refuse rather than redact (egress).
//  - Placeholders carry the KIND only — never any part of the value.

'use strict';

const { redactSecrets, scanForSecrets } = require('../../utils/secretRedaction');

const KNOWN = { knownSecrets: ['hunter2-is-a-real-password-in-this-fixture'] };

describe('US-FW-181 secret redaction at boundaries', () => {
  test('SR-a: an API-key-shaped value in a tool result is redacted before payload use', () => {
    const out = redactSecrets('the key is sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ok', KNOWN);
    expect(out).not.toContain('sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    expect(out).toMatch(/\[redacted:/);
  });

  test('SR-b: a configured secret value in receipt arguments is redacted, the receipt stays useful', () => {
    const receipt = { tool: 'login', args: { user: 'op', password: 'hunter2-is-a-real-password-in-this-fixture' } };
    const out = redactSecrets(receipt, KNOWN);
    expect(JSON.stringify(out)).not.toContain('hunter2-is-a-real-password-in-this-fixture');
    expect(out.tool).toBe('login');
    expect(out.args.user).toBe('op');
  });

  test('SR-c: a secret inside a leg result is redacted before parent assembly', () => {
    const out = redactSecrets({ summary: 'token: ghp_abcdefghijklmnopqrstuvwxyz0123456789' }, KNOWN);
    expect(JSON.stringify(out)).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123456789');
  });

  test('SR-d: ordinary content is unchanged', () => {
    const text = 'The deploy finished at 3pm and the report is in the shared folder.';
    expect(redactSecrets(text, KNOWN)).toBe(text);
  });

  test('SR-e: credentials embedded in a URL are redacted, the URL stays readable', () => {
    const out = redactSecrets('fetch https://user:somepassword@example.com/data', KNOWN);
    expect(out).not.toContain('somepassword');
    expect(out).toContain('example.com/data');
  });

  test('SR-f: scanForSecrets reports kinds without values', () => {
    const found = scanForSecrets('Authorization: Bearer abcdefghijklmnopqrstuvwxyz.0123456789', KNOWN);
    expect(found.length).toBeGreaterThan(0);
    expect(JSON.stringify(found)).not.toContain('abcdefghijklmnopqrstuvwxyz.0123456789');
  });

  test('SR-g: odd input never throws and never invents content', () => {
    expect(() => redactSecrets(null, KNOWN)).not.toThrow();
    expect(() => redactSecrets(42, KNOWN)).not.toThrow();
    expect(redactSecrets('', KNOWN)).toBe('');
  });
});
