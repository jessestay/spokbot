// shipped-role-defaults.test.js — US-FW-062 (registry US-142):
// every role in the shipped roster carries a curated default
// model assignment, chosen as the best fit for that role's
// work at ship time, so a fresh crew is already specialized
// before anyone configures anything.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/shippedRoleModels.js, does NOT exist yet —
// and neither do the US-133/US-137 modules it extends
// (utils/roleModel.js, utils/queueModelDispatch.js) — this
// suite is RED until they land.
//
// The contract pinned here (all pure; no network):
//  - SHIPPED_ROLE_MODELS is exported DATA (role id -> model),
//    versioned with the product — assignments live in the
//    shipped configuration, never hard-coded in routing logic
//  - shippedModelFor(roleId) reads the data (null if none)
//  - validateShippedCoverage(rosterRoleIds)
//      -> { complete, missing }: missing names every roster
//      role with no shipped assignment
//  - resolveRoleModel (US-133) precedence becomes: operator
//    override (source 'role') -> shipped default (source
//    'shipped-default') -> crew default (source 'default');
//    config carries the shipped layer as config.shippedDefaults
//  - planQueueDispatch (US-137) receipts record that same
//    source, so a receipt shows whether the model came from
//    the shipped default, an operator override, or the
//    crew-default fallback
//  - the video specialist (US-138) ships covered too, without
//    modifying US-FW-058
'use strict';

const {
  SHIPPED_ROLE_MODELS,
  shippedModelFor,
  validateShippedCoverage,
} = require('../../utils/shippedRoleModels');
const { resolveRoleModel } = require('../../utils/roleModel');
const { planQueueDispatch } = require('../../utils/queueModelDispatch');

// The shipped roster: the 11 current roles (ids from config.js
// AGENTS) plus the video and image specialists.
const SHIPPED_ROSTER = [
  'execPM', 'cto', 'cmo', 'cco', 'cuxo', 'cro',
  'cfo', 'lawyer', 'hr', 'jobcoach', 'facebook',
  'video-producer', 'image-specialist',
];
const CREW_DEFAULT = 'local-default-llm';
const ALL_MODELS = [CREW_DEFAULT, ...Object.values(SHIPPED_ROLE_MODELS || {}), 'operator-pick'];

function freshConfig(extra = {}) {
  return {
    defaultModel: CREW_DEFAULT,
    roleModels: {},
    shippedDefaults: SHIPPED_ROLE_MODELS,
    availableModels: ALL_MODELS,
    ...extra,
  };
}

describe('shippedRoleModels — roles ship with best-fit default LLMs (US-142)', () => {
  test('SD-a the shipped assignments cover every role in the shipped roster', () => {
    const v = validateShippedCoverage(SHIPPED_ROSTER);
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('SD-b the assignments are exported data that shippedModelFor reads', () => {
    expect(typeof SHIPPED_ROLE_MODELS).toBe('object');
    for (const roleId of ['cto', 'lawyer', 'cfo', 'video-producer', 'image-specialist']) {
      expect(typeof SHIPPED_ROLE_MODELS[roleId]).toBe('string');
      expect(SHIPPED_ROLE_MODELS[roleId].length).toBeGreaterThan(0);
      expect(shippedModelFor(roleId)).toBe(SHIPPED_ROLE_MODELS[roleId]);
    }
    expect(shippedModelFor('role-that-does-not-exist')).toBeNull();
  });

  test('SD-c the coverage check names a roster role with no shipped assignment', () => {
    const v = validateShippedCoverage([...SHIPPED_ROSTER, 'brand-new-role']);
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('brand-new-role');
  });

  test('SD-d with zero operator configuration, a role resolves to its shipped assignment', () => {
    const r = resolveRoleModel('cto', freshConfig());
    expect(r.model).toBe(SHIPPED_ROLE_MODELS.cto);
    expect(r.source).toBe('shipped-default');
  });

  test('SD-e an operator override wins over the shipped default; removing it restores the shipped default', () => {
    const overridden = resolveRoleModel('cto', freshConfig({ roleModels: { cto: 'operator-pick' } }));
    expect(overridden.model).toBe('operator-pick');
    expect(overridden.source).toBe('role');
    const restored = resolveRoleModel('cto', freshConfig());
    expect(restored.model).toBe(SHIPPED_ROLE_MODELS.cto);
    expect(restored.source).toBe('shipped-default');
  });

  test('SD-f a role with no shipped assignment and no override falls back to the crew default', () => {
    const config = freshConfig({ shippedDefaults: {} });
    const r = resolveRoleModel('cto', config);
    expect(r.model).toBe(CREW_DEFAULT);
    expect(r.source).toBe('default');
  });

  test('SD-g a dispatch receipt records the shipped-default source', () => {
    const p = planQueueDispatch({ roleId: 'lawyer', config: freshConfig(), availableModels: ALL_MODELS });
    expect(p.ok).toBe(true);
    expect(p.model).toBe(SHIPPED_ROLE_MODELS.lawyer);
    expect(p.receipt).toEqual(expect.objectContaining({
      roleId: 'lawyer',
      model: SHIPPED_ROLE_MODELS.lawyer,
      source: 'shipped-default',
    }));
  });

  test('SD-h the video specialist ships with its own assignment (US-138 covered, US-FW-058 untouched)', () => {
    expect(typeof SHIPPED_ROLE_MODELS['video-producer']).toBe('string');
    expect(SHIPPED_ROLE_MODELS['video-producer'].length).toBeGreaterThan(0);
    const r = resolveRoleModel('video-producer', freshConfig());
    expect(r.model).toBe(SHIPPED_ROLE_MODELS['video-producer']);
    expect(r.source).toBe('shipped-default');
  });
});
