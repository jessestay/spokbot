// engine/tests/runaway-autonomy-bounds.test.js — US-FW-186 (registry US-241).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the run-level budget and
// the autonomous tool profile land. Contract pinned:
//
//  - createRunBudget({ limits }) -> a budget shared by parent and legs.
//    chargeRunBudget(budget, { toolCalls, modelTokens }) charges the SAME
//    budget from any leg; budgetExhausted(budget) reflects the aggregate.
//  - autonomousToolProfile(duty) -> read + in-sandbox write tools only;
//    send / publish / spend / destructive tools are absent unless a live
//    owner directive armed a named action (armedActions list).
//  - checkDirectiveRate({ source, channel, window }, history) -> refuses
//    beyond the configured per-source rate.

'use strict';

const {
  createRunBudget,
  chargeRunBudget,
  budgetExhausted,
  autonomousToolProfile,
  checkDirectiveRate,
} = require('../../utils/runBounds');

describe('US-FW-186 runaway and autonomy bounds', () => {
  test('RA-a: legs share one aggregate budget — parallel legs cannot each spend a full one', () => {
    const b = createRunBudget({ limits: { toolCalls: 10, modelTokens: 1000 } });
    chargeRunBudget(b, { toolCalls: 6, modelTokens: 400 }, { leg: 'cmo' });
    chargeRunBudget(b, { toolCalls: 4, modelTokens: 400 }, { leg: 'cco' });
    expect(budgetExhausted(b)).toBe(true);
  });

  test('RA-b: a run inside its ceiling is not exhausted', () => {
    const b = createRunBudget({ limits: { toolCalls: 10, modelTokens: 1000 } });
    chargeRunBudget(b, { toolCalls: 3, modelTokens: 100 }, { leg: 'cro' });
    expect(budgetExhausted(b)).toBe(false);
  });

  test('RA-c: consumption is visible per leg against the shared ceiling', () => {
    const b = createRunBudget({ limits: { toolCalls: 10, modelTokens: 1000 } });
    chargeRunBudget(b, { toolCalls: 2, modelTokens: 50 }, { leg: 'cmo' });
    expect(b.byLeg.cmo.toolCalls).toBe(2);
    expect(b.used.toolCalls).toBe(2);
  });

  test('RA-d: the autonomous profile excludes send, publish, spend, and destructive tools', () => {
    const tools = autonomousToolProfile({ id: 'morning-sweep' });
    for (const t of ['slack_send', 'postiz_publish', 'stripe_charge', 'file_delete', 'shell_exec']) {
      expect(tools).not.toContain(t);
    }
    expect(tools).toContain('webFetch');
  });

  test('RA-e: an owner-armed named action is permitted for that action only', () => {
    const tools = autonomousToolProfile({ id: 'daily-post', armedActions: [{ tool: 'postiz_publish', armedBy: 'owner_directive' }] });
    expect(tools).toContain('postiz_publish');
    expect(tools).not.toContain('slack_send');
  });

  test('RA-f: directive intake beyond the per-source rate is refused', () => {
    const history = Array.from({ length: 5 }, (_, i) => ({ source: 'channel-guest', at: 1000 + i }));
    const r = checkDirectiveRate({ source: 'channel-guest', channel: 'C1', window: { max: 5, ms: 60000 }, now: 2000 }, history);
    expect(r.allowed).toBe(false);
  });

  test('RA-g: the owner is bounded by the run budget, not the intake rate', () => {
    const history = Array.from({ length: 50 }, (_, i) => ({ source: 'owner', at: 1000 + i }));
    const r = checkDirectiveRate({ source: 'owner', channel: 'C1', window: { max: 5, ms: 60000 }, now: 2000 }, history);
    expect(r.allowed).toBe(true);
  });
});
