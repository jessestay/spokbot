// standing-watch.test.js — US-FW-125 (registry US-205):
// Standing watches: check on schedule, speak only on a
// trigger.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/standingWatch.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. The
// Muse operation runs standing watches that stay silent on a
// routine check, report only on a trigger met in a live check
// from the same run, and never buy or book anything.
//
// The contract pinned here (all pure / fake data; no network):
//  - evaluateWatch({ observations, trigger, runStartedAt }) ->
//      { state: 'triggered', action: 'report_trigger', evidence }
//        only when trigger(observation) holds for an observation
//        with observedAt >= runStartedAt; evidence is that
//        observation;
//      { state: 'silent' } otherwise — a routine check that
//        finds nothing is not a report, and an observation from
//        before this run cannot trigger
//  - no result in any state carries a buy / book / order /
//      purchase action; 'report_trigger' is the ceiling
//  - assertWatchReadOnly(plan) -> true for a read-only plan,
//      false for any plan carrying a purchase or booking action
//      as a single `action` string or in an `actions` list
'use strict';

const {
  evaluateWatch,
  assertWatchReadOnly,
} = require('../../utils/standingWatch');

const RUN_START = 1_700_000_000_000;
const priceAtOrBelow100 = (obs) => typeof obs.price === 'number' && obs.price <= 100;
const FORBIDDEN = ['buy', 'book', 'order', 'purchase'];

describe('standingWatch — speak only on a trigger, never purchase (US-205)', () => {
  test('SW-a a trigger met in this run reports the trigger with its evidence', () => {
    const obs = { observedAt: RUN_START + 1000, price: 89 };
    const res = evaluateWatch({ observations: [obs], trigger: priceAtOrBelow100, runStartedAt: RUN_START });
    expect(res.state).toBe('triggered');
    expect(res.action).toBe('report_trigger');
    expect(res.evidence).toEqual(obs);
  });

  test('SW-b a routine check that meets no trigger stays silent', () => {
    const res = evaluateWatch({
      observations: [{ observedAt: RUN_START + 1000, price: 140 }],
      trigger: priceAtOrBelow100,
      runStartedAt: RUN_START,
    });
    expect(res).toEqual({ state: 'silent' });
  });

  test('SW-c no observations stays silent', () => {
    const res = evaluateWatch({ observations: [], trigger: priceAtOrBelow100, runStartedAt: RUN_START });
    expect(res).toEqual({ state: 'silent' });
  });

  test('SW-d an observation from before this run cannot trigger, however well it matches', () => {
    const stale = { observedAt: RUN_START - 60 * 1000, price: 50 };
    const fresh = { observedAt: RUN_START + 1000, price: 140 };
    const res = evaluateWatch({ observations: [stale, fresh], trigger: priceAtOrBelow100, runStartedAt: RUN_START });
    expect(res).toEqual({ state: 'silent' });
  });

  test('SW-e no watch result in any state carries a purchase or booking action', () => {
    const triggered = evaluateWatch({
      observations: [{ observedAt: RUN_START + 1000, price: 89 }],
      trigger: priceAtOrBelow100,
      runStartedAt: RUN_START,
    });
    const silent = evaluateWatch({ observations: [], trigger: priceAtOrBelow100, runStartedAt: RUN_START });
    for (const res of [triggered, silent]) {
      expect(FORBIDDEN).not.toContain(res.action);
    }
    expect(triggered.action).toBe('report_trigger');
  });

  test('SW-f the read-only guard accepts a read-only plan', () => {
    expect(assertWatchReadOnly({ actions: ['check', 'report_trigger'] })).toBe(true);
    expect(assertWatchReadOnly({ action: 'check' })).toBe(true);
  });

  test('SW-g the read-only guard rejects any plan carrying a purchase or booking action', () => {
    expect(assertWatchReadOnly({ actions: ['check', 'buy'] })).toBe(false);
    expect(assertWatchReadOnly({ action: 'book' })).toBe(false);
    expect(assertWatchReadOnly({ actions: ['order'] })).toBe(false);
  });
});
