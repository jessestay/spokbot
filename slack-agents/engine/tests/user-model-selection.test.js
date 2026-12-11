// user-model-selection.test.js — US-FW-066 (registry US-146):
// a user-facing model-selection surface: pick the crew's
// models in chat instead of editing a server config file.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/userModelSelection.js, does NOT exist yet —
// this suite is RED until it lands, on top of the routing
// config US-FW-053 / US-133 already defines.
//
// Origin: persona campaign row #67 (LLM-agnostic), scored
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-11-29.
// Routing honors config (models.yaml tier chains, the Gate 1
// served-routes guard), but the models.yaml header states the
// only selection mechanism plainly: "Edit this file to switch
// models." There is no chat or UI surface; a user saying
// "switch my Bot to model X" in Slack gets nothing.
//
// The contract pinned here (all pure; no network, no file I/O).
// Config is a plain object in the US-133 shape plus tier
// chains: { defaultModel, roleModels: { <roleId>: model },
// tiers: { <tier>: [model, ...] }, availableModels: [...] }.
//  - classifyModelSelectionRequest(text)
//      -> { kind: 'tier', tier, model }
//       | { kind: 'role', roleId, model }
//       | { kind: 'show', tier?, roleId? }
//       | null
//  - applyModelSelection(config, selection)
//      -> { ok: true, config, change } | { ok: false, reason, config }
//         tier: model becomes the chain head, fallbacks preserved
//         role: roleModels[roleId] set, other roles untouched
//         unknown model -> refused 'unknown_model', config unchanged
//         unknown tier  -> refused 'unknown_tier', config unchanged
//         the input config is never mutated
//  - buildModelSelectionReply(result) -> text naming what
//    changed and the model in effect, or the refusal with the
//    requested model, a plain nothing-changed statement, and
//    the pickable models
//  - describeModelSelection(config, query) -> text naming the
//    tier's head model, or the role's override / the default
'use strict';

const {
  classifyModelSelectionRequest,
  applyModelSelection,
  buildModelSelectionReply,
  describeModelSelection,
} = require('../../utils/userModelSelection');

function newConfig() {
  return {
    defaultModel: 'local-default-llm',
    roleModels: { cto: 'strong-reasoner' },
    tiers: {
      quick: ['fast-hauler', 'local-default-llm'],
      smart: ['local-default-llm', 'fast-hauler'],
      best: ['strong-reasoner'],
    },
    availableModels: ['local-default-llm', 'strong-reasoner', 'fast-hauler'],
  };
}

describe('userModelSelection — user-facing model selection (US-146)', () => {
  test('MS-a a tier-switch ask classifies as a tier selection; an ordinary task classifies null', () => {
    expect(classifyModelSelectionRequest('Switch the smart tier to fast-hauler.'))
      .toEqual({ kind: 'tier', tier: 'smart', model: 'fast-hauler' });
    expect(classifyModelSelectionRequest('Write the weekly status report and post it in this channel.')).toBeNull();
    expect(classifyModelSelectionRequest('')).toBeNull();
  });

  test('MS-b a per-Bot ask classifies as a role selection with the roster id resolved', () => {
    expect(classifyModelSelectionRequest('Use strong-reasoner for the CTO.'))
      .toEqual({ kind: 'role', roleId: 'cto', model: 'strong-reasoner' });
    expect(classifyModelSelectionRequest('Have the Lawyer use fast-hauler.'))
      .toEqual({ kind: 'role', roleId: 'lawyer', model: 'fast-hauler' });
  });

  test('MS-c a what-is-in-effect ask classifies as a show request', () => {
    expect(classifyModelSelectionRequest('What model is the smart tier using?'))
      .toEqual(expect.objectContaining({ kind: 'show', tier: 'smart' }));
    expect(classifyModelSelectionRequest('What model is the Lawyer on?'))
      .toEqual(expect.objectContaining({ kind: 'show', roleId: 'lawyer' }));
  });

  test('MS-d a tier selection makes the model the chain head and preserves the fallbacks', () => {
    const config = newConfig();
    const result = applyModelSelection(config, { kind: 'tier', tier: 'smart', model: 'fast-hauler' });
    expect(result.ok).toBe(true);
    expect(result.config.tiers.smart).toEqual(['fast-hauler', 'local-default-llm']);
    expect(result.config.tiers.quick).toEqual(['fast-hauler', 'local-default-llm']);
    expect(result.config.tiers.best).toEqual(['strong-reasoner']);
    expect(result.change).toEqual(expect.objectContaining({ kind: 'tier', tier: 'smart', model: 'fast-hauler' }));
  });

  test('MS-e a role selection sets only that role\'s model', () => {
    const config = newConfig();
    const result = applyModelSelection(config, { kind: 'role', roleId: 'lawyer', model: 'fast-hauler' });
    expect(result.ok).toBe(true);
    expect(result.config.roleModels.lawyer).toBe('fast-hauler');
    expect(result.config.roleModels.cto).toBe('strong-reasoner');
    expect(result.config.defaultModel).toBe('local-default-llm');
  });

  test('MS-f an unavailable model is refused and never written into the configuration', () => {
    const config = newConfig();
    const result = applyModelSelection(config, { kind: 'tier', tier: 'smart', model: 'model-that-does-not-exist' });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('unknown_model');
    expect(result.config).toEqual(config);
    expect(JSON.stringify(result.config)).not.toMatch(/model-that-does-not-exist/);
  });

  test('MS-g an unknown tier is refused and the configuration is unchanged', () => {
    const config = newConfig();
    const result = applyModelSelection(config, { kind: 'tier', tier: 'turbo', model: 'fast-hauler' });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('unknown_tier');
    expect(result.config).toEqual(config);
  });

  test('MS-h applying a selection never mutates the input config', () => {
    const config = newConfig();
    const snapshot = JSON.parse(JSON.stringify(config));
    applyModelSelection(config, { kind: 'tier', tier: 'smart', model: 'fast-hauler' });
    applyModelSelection(config, { kind: 'role', roleId: 'lawyer', model: 'fast-hauler' });
    expect(config).toEqual(snapshot);
  });

  test('MS-i replies name what changed, or plainly refuse and list the pickable models', () => {
    const config = newConfig();
    const applied = applyModelSelection(config, { kind: 'tier', tier: 'smart', model: 'fast-hauler' });
    const successText = buildModelSelectionReply(applied);
    expect(successText).toMatch(/smart/);
    expect(successText).toMatch(/fast-hauler/);
    const refused = applyModelSelection(config, { kind: 'tier', tier: 'smart', model: 'model-that-does-not-exist' });
    const refusalText = buildModelSelectionReply(refused);
    expect(refusalText).toMatch(/model-that-does-not-exist/);
    expect(refusalText).toMatch(/nothing|no change|not changed/i);
    expect(refusalText).toMatch(/strong-reasoner/);
    expect(refusalText).not.toMatch(/now uses|switched to/i);
  });

  test('MS-j the effective selection describes the tier head and the role override or default', () => {
    const config = newConfig();
    expect(describeModelSelection(config, { tier: 'smart' })).toMatch(/local-default-llm/);
    expect(describeModelSelection(config, { roleId: 'cto' })).toMatch(/strong-reasoner/);
    expect(describeModelSelection(config, { roleId: 'lawyer' })).toMatch(/local-default-llm/);
  });
});
