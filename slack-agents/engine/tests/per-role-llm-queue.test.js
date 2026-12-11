// per-role-llm-queue.test.js — US-FW-057 (registry US-137):
// a directive dispatched from the build queue executes on its
// role's configured LLM (US-FW-053), and the run's receipt
// records the model actually used.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/queueModelDispatch.js, does NOT exist yet —
// this suite is RED until it lands and the queue's dispatch
// path consults it.
//
// The contract pinned here (all pure; no network):
//  - planQueueDispatch({ roleId, config, availableModels })
//      -> { ok, roleId, model, source, fallback, fallbackReason,
//           receipt: { roleId, model, source, fallback } }
//  - explicit role config   -> that model, receipt source 'role'
//  - no role config         -> global default, source 'default'
//  - the plan is computed from the config as it stands at
//    dispatch time: a saved change governs the NEXT dispatch
//    with no restart (configuration is the source of truth)
//  - override unavailable   -> dispatch on the default, receipt
//    records fallback + reason, receipt never names the
//    unavailable override as the model used
//  - default unavailable    -> { ok: false, error } naming the
//    default model; no substitute is silently chosen
//  - overrides are isolated: one role's override never changes
//    another role's dispatch plan
'use strict';

const { planQueueDispatch } = require('../../utils/queueModelDispatch');

const CONFIG = {
  defaultModel: 'local-default-llm',
  roleModels: { cto: 'strong-reasoner' },
};
const AVAILABLE = ['local-default-llm', 'strong-reasoner', 'fast-hauler'];

describe('queueModelDispatch — per-role LLM choice in the build queue (US-137)', () => {
  test('PQ-a a configured role dispatches on its configured model', () => {
    const p = planQueueDispatch({ roleId: 'cto', config: CONFIG, availableModels: AVAILABLE });
    expect(p.ok).toBe(true);
    expect(p.model).toBe('strong-reasoner');
    expect(p.receipt).toEqual(expect.objectContaining({ roleId: 'cto', model: 'strong-reasoner', source: 'role' }));
  });

  test('PQ-b an unconfigured role dispatches on the global default', () => {
    const p = planQueueDispatch({ roleId: 'lawyer', config: CONFIG, availableModels: AVAILABLE });
    expect(p.ok).toBe(true);
    expect(p.model).toBe('local-default-llm');
    expect(p.receipt).toEqual(expect.objectContaining({ roleId: 'lawyer', model: 'local-default-llm', source: 'default' }));
  });

  test('PQ-c a saved config change governs the next dispatch, no restart', () => {
    const changed = { ...CONFIG, roleModels: { lawyer: 'fast-hauler' } };
    const p = planQueueDispatch({ roleId: 'lawyer', config: changed, availableModels: AVAILABLE });
    expect(p.ok).toBe(true);
    expect(p.model).toBe('fast-hauler');
    expect(p.receipt.source).toBe('role');
  });

  test('PQ-d an unavailable override falls back, recorded on the receipt', () => {
    const cfg = { ...CONFIG, roleModels: { cto: 'model-that-does-not-exist' } };
    const p = planQueueDispatch({ roleId: 'cto', config: cfg, availableModels: AVAILABLE });
    expect(p.ok).toBe(true);
    expect(p.model).toBe('local-default-llm');
    expect(p.fallback).toBe(true);
    expect(p.fallbackReason).toBe('override_unavailable');
    expect(p.receipt.model).toBe('local-default-llm');
    expect(p.receipt.source).toBe('fallback');
    expect(p.receipt.model).not.toBe('model-that-does-not-exist');
  });

  test('PQ-e an unavailable default fails visibly, naming the default', () => {
    const p = planQueueDispatch({ roleId: 'lawyer', config: CONFIG, availableModels: ['strong-reasoner'] });
    expect(p.ok).toBe(false);
    expect(p.error).toContain('local-default-llm');
    expect(p.model).toBeUndefined();
  });

  test('PQ-f every dispatch plan carries a complete receipt', () => {
    const p = planQueueDispatch({ roleId: 'cmo', config: CONFIG, availableModels: AVAILABLE });
    expect(p.receipt).toEqual(expect.objectContaining({
      roleId: 'cmo',
      model: expect.any(String),
      source: expect.any(String),
    }));
  });

  test('PQ-g overrides are isolated per role at dispatch', () => {
    const a = planQueueDispatch({ roleId: 'cto', config: CONFIG, availableModels: AVAILABLE });
    const b = planQueueDispatch({ roleId: 'cfo', config: CONFIG, availableModels: AVAILABLE });
    expect(a.model).toBe('strong-reasoner');
    expect(b.model).toBe('local-default-llm');
    expect(b.receipt.source).toBe('default');
  });
});
