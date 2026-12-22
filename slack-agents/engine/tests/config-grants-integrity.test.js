// engine/tests/config-grants-integrity.test.js — US-FW-187 (registry US-242).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the seal and verification
// land. Contract pinned:
//
//  - sealConfig({ files, key }) -> an operator-held integrity value over
//    the permission-bearing configuration set.
//  - verifyConfigSeal({ files, key }) -> { ok: true } only when every
//    sealed file matches; a changed or missing file yields
//    { ok: false, failedFile }.
//  - On verification failure the engine's effective tool state is
//    restricted: engineToolState(verification) -> 'full' | 'restricted',
//    where 'restricted' permits read-only and in-sandbox tools only.
//  - checkCrewWriteToSealedPath(path, sealedSet) -> refuses crew writes
//    to any sealed path, for every role.

'use strict';

const {
  sealConfig,
  verifyConfigSeal,
  engineToolState,
  checkCrewWriteToSealedPath,
} = require('../../utils/configSeal');

const KEY = 'operator-held-test-key';
const FILES = {
  'hands/grants.json': '{ "roles": { "cro": { "servers": ["tavily"] } } }',
  'config/routes.json': '{ "default": "local" }',
};

describe('US-FW-187 config and grants integrity', () => {
  test('CI-a: an untouched sealed configuration verifies', () => {
    const seal = sealConfig({ files: FILES, key: KEY });
    expect(verifyConfigSeal({ files: FILES, key: KEY, seal }).ok).toBe(true);
    expect(engineToolState({ ok: true })).toBe('full');
  });

  test('CI-b: an edited grants file fails verification and restricts the engine', () => {
    const seal = sealConfig({ files: FILES, key: KEY });
    const edited = { ...FILES, 'hands/grants.json': '{ "roles": { "cro": { "servers": ["tavily", "desktop-commander"] } } }' };
    const v = verifyConfigSeal({ files: edited, key: KEY, seal });
    expect(v.ok).toBe(false);
    expect(v.failedFile).toBe('hands/grants.json');
    expect(engineToolState(v)).toBe('restricted');
  });

  test('CI-c: a missing sealed file is a failure, never a silent default', () => {
    const seal = sealConfig({ files: FILES, key: KEY });
    const missing = { 'config/routes.json': FILES['config/routes.json'] };
    const v = verifyConfigSeal({ files: missing, key: KEY, seal });
    expect(v.ok).toBe(false);
    expect(engineToolState(v)).toBe('restricted');
  });

  test('CI-d: crew writes to a sealed path are refused for every role', () => {
    const sealed = Object.keys(FILES);
    for (const role of ['ceo', 'cto', 'cro']) {
      const r = checkCrewWriteToSealedPath('hands/grants.json', sealed, { role });
      expect(r.allowed).toBe(false);
    }
  });

  test('CI-e: crew writes outside the sealed set are unaffected', () => {
    const r = checkCrewWriteToSealedPath('agent-sandbox/notes.txt', Object.keys(FILES), { role: 'cro' });
    expect(r.allowed).toBe(true);
  });

  test('CI-f: the wrong key cannot verify or re-seal', () => {
    const seal = sealConfig({ files: FILES, key: KEY });
    expect(verifyConfigSeal({ files: FILES, key: 'attacker-key', seal }).ok).toBe(false);
  });

  test('CI-g: restoring the sealed content restores full state only after a passing verification', () => {
    const seal = sealConfig({ files: FILES, key: KEY });
    const v = verifyConfigSeal({ files: FILES, key: KEY, seal });
    expect(v.ok).toBe(true);
    expect(engineToolState(v)).toBe('full');
  });
});
