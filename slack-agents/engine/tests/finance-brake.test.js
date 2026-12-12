// finance-brake.test.js — US-FW-114 (registry US-194):
// The finance brake: a mechanical high-water-mark guardrail.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/financeBrake.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// guards positions with a pre-decided trigger at a fixed
// fraction of the high-water mark, checked only against
// reconciled numbers, with an ordered de-risk plan; Spokbot
// has no such guardrail yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - computeTrigger(highWaterMark) -> 85% of the mark,
//      rounded to cents
//  - evaluateBrake({ total, highWaterMark, components }) ->
//      { fired, trigger, distance, dataFailure }; fired only
//      when the components reconcile with the total and the
//      total is at or below the trigger; a reconciliation
//      failure is dataFailure: true and fired: false
//  - planDerisk(state) -> the ordered de-risk plan as data
//      only (JSON-serializable steps): cancel resting orders,
//      close the position, verify zero open orders, record
//      the event, and a final verify step; the plan names
//      the survivor-order rule; the module never executes
'use strict';

const {
  computeTrigger,
  evaluateBrake,
  planDerisk,
} = require('../../utils/financeBrake');

describe('financeBrake — the high-water-mark guardrail (US-194)', () => {
  test('FB-a the trigger is 85 percent of the high-water mark, rounded to cents', () => {
    expect(computeTrigger(1000)).toBe(850);
    expect(computeTrigger(200)).toBe(170);
    expect(computeTrigger(333.33)).toBe(283.33);
    expect(computeTrigger(0)).toBe(0);
  });

  test('FB-b a reconciled total at or below the trigger fires the brake', () => {
    const at = evaluateBrake({
      total: 850, highWaterMark: 1000, components: [500, 350],
    });
    expect(at).toEqual({
      fired: true, trigger: 850, distance: 0, dataFailure: false,
    });
    const below = evaluateBrake({
      total: 800, highWaterMark: 1000, components: [500, 300],
    });
    expect(below.fired).toBe(true);
    expect(below.distance).toBe(-50);
    expect(below.dataFailure).toBe(false);
  });

  test('FB-c a reconciled total above the trigger does not fire', () => {
    const res = evaluateBrake({
      total: 900, highWaterMark: 1000, components: [500, 400],
    });
    expect(res).toEqual({
      fired: false, trigger: 850, distance: 50, dataFailure: false,
    });
  });

  test('FB-d components that do not reconcile are a data failure and never fire', () => {
    const res = evaluateBrake({
      total: 800, highWaterMark: 1000, components: [500, 200],
    });
    expect(res.dataFailure).toBe(true);
    expect(res.fired).toBe(false);
    expect(res.trigger).toBe(850);
  });

  test('FB-e the de-risk plan is ordered data, names the survivor-order rule, and ends with a verify step', () => {
    const plan = planDerisk({ contract: 'FAKE-CONTRACT-1', quantity: 2 });
    expect(Array.isArray(plan)).toBe(true);
    expect(() => JSON.stringify(plan)).not.toThrow();
    const actions = plan.map((s) => s.action);
    expect(actions).toEqual([
      'cancel_resting_orders',
      'close_position',
      'verify_zero_open_orders',
      'record_event',
      'verify_no_surviving_orders',
    ]);
    expect(actions[actions.length - 1]).toMatch(/^verify/);
    expect(JSON.stringify(plan)).toMatch(/no resting order may survive/i);
    expect(plan[0].contract).toBe('FAKE-CONTRACT-1');
    for (const step of plan) {
      expect(typeof step).toBe('object');
      for (const value of Object.values(step)) {
        expect(typeof value).not.toBe('function');
      }
    }
  });
});
