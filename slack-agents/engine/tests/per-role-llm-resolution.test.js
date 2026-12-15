// per-role-llm-resolution.test.js — US-FW-053 (registry US-133):
// each role runs on its own configured LLM, defaulting to the
// global default local LLM, with configuration as the single
// source of truth.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/roleModel.js, does NOT exist yet — this
// suite is RED until it lands. (The story was filed 2026-11-29
// naming this suite; the suite itself is authored here to
// complete the story's test layer.)
//
// The contract pinned here (all pure; no network). Config is a
// plain object: { defaultModel, roleModels: { <roleId>: model },
// availableModels: [ ... ] }.
//  - resolveRoleModel(roleId, config)
//      -> { model, source, requestedModel?, fallbackReason? }
//  - no override            -> { model: default, source: 'default' }
//  - override set           -> { model: override, source: 'role' }
//  - one role's override never changes another role's answer
//  - override cleared       -> default again (config alone decides)
//  - two config snapshots   -> each resolution follows its own
//    snapshot (configuration is the single source of truth)
//  - override unavailable   -> { model: default, source:
//    'fallback', fallbackReason: 'override_unavailable',
//    requestedModel: <override> } — never the override itself
//  - listEffectiveAssignments(config, roleIds)
//      -> one { roleId, model, source } entry per role, so the
//    operator sees every role's effective model in one place
'use strict';

const { resolveRoleModel, listEffectiveAssignments } = require('../../utils/roleModel');

const CONFIG = {
  defaultModel: 'local-default-llm',
  roleModels: { cto: 'strong-reasoner' },
  availableModels: ['local-default-llm', 'strong-reasoner', 'fast-hauler'],
};

describe('roleModel — per-role LLM resolution (US-133)', () => {
  test('RLM-a a role with no override resolves to the global default', () => {
    const r = resolveRoleModel('lawyer', CONFIG);
    expect(r.model).toBe('local-default-llm');
    expect(r.source).toBe('default');
  });

  test('RLM-b a role with an override resolves to its configured model', () => {
    const r = resolveRoleModel('cto', CONFIG);
    expect(r.model).toBe('strong-reasoner');
    expect(r.source).toBe('role');
  });

  test('RLM-c one role\'s override does not affect another role', () => {
    const r = resolveRoleModel('cmo', CONFIG);
    expect(r.model).toBe('local-default-llm');
    expect(r.source).toBe('default');
  });

  test('RLM-d a cleared override returns the role to the default', () => {
    const cleared = { ...CONFIG, roleModels: {} };
    const r = resolveRoleModel('cto', cleared);
    expect(r.model).toBe('local-default-llm');
    expect(r.source).toBe('default');
  });

  test('RLM-e configuration is the source of truth across snapshots', () => {
    const before = { ...CONFIG, roleModels: { lawyer: 'fast-hauler' } };
    const after = { ...CONFIG, roleModels: { lawyer: 'strong-reasoner' } };
    expect(resolveRoleModel('lawyer', before).model).toBe('fast-hauler');
    expect(resolveRoleModel('lawyer', after).model).toBe('strong-reasoner');
  });

  test('RLM-f an unavailable override falls back to the default, recorded', () => {
    const cfg = { ...CONFIG, roleModels: { cto: 'model-that-does-not-exist' } };
    const r = resolveRoleModel('cto', cfg);
    expect(r.model).toBe('local-default-llm');
    expect(r.source).toBe('fallback');
    expect(r.fallbackReason).toBe('override_unavailable');
    expect(r.requestedModel).toBe('model-that-does-not-exist');
    expect(r.model).not.toBe('model-that-does-not-exist');
  });

  test('RLM-g an unknown role with no override resolves to the default', () => {
    const r = resolveRoleModel('role-not-in-config', CONFIG);
    expect(r.model).toBe('local-default-llm');
    expect(r.source).toBe('default');
  });

  test('RLM-h effective assignments list every role with its source', () => {
    const rows = listEffectiveAssignments(CONFIG, ['cto', 'lawyer', 'cmo']);
    expect(rows).toHaveLength(3);
    const byRole = Object.fromEntries(rows.map((x) => [x.roleId, x]));
    expect(byRole.cto).toEqual(expect.objectContaining({ model: 'strong-reasoner', source: 'role' }));
    expect(byRole.lawyer).toEqual(expect.objectContaining({ model: 'local-default-llm', source: 'default' }));
    expect(byRole.cmo).toEqual(expect.objectContaining({ model: 'local-default-llm', source: 'default' }));
  });
});
