// postiz-queue-guardrail.test.js — US-FW-065 (registry US-145):
// a crew's Postiz assigns Buffer-style queue slots itself —
// the next grid slot that respects a hard minimum gap, the
// channel's daily cap when configured, and a stagger across
// a set's channels — so queued posts spread across the day.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The
// module under test, utils/postizQueueGuardrail.js, does NOT
// exist yet — this suite is RED until it lands. The module
// pins the queue-assignment ALGORITHM; the Postiz patch
// (patches/postiz-queue-guardrail/) implements the identical
// algorithm in TypeScript inside Postiz, so the crew's own
// tooling and the patched Postiz can never drift apart on
// what "the next slot" means.
//
// Origin: Jesse's direction, 2026-11-30 — "Let's submit
// and add a patch to postiz that does this and ships with
// spokbot. Same coding rules as spokbot." The "this" is the
// master posting guardrail (Standing Rule 29): Postiz's own
// findFreeDateTime picks the least-loaded configured posting
// time — no per-slot capacity, no minimum gap, no stagger,
// no daily cap — and POST /posts takes an explicit date with
// no queue mode, so an external ledger enforces the spread
// by hand today. Later on 2026-11-30 Jesse retired the fixed
// daily cap ("there can never be too much as long as we're
// consistent and spread out through the day"), so the cap is
// configuration that defaults to none; grid + gap bound the
// day.
//
// The contract pinned here (all pure / in-memory; times are
// channel-local wall clock, the semantics slots.py uses):
//  - DEFAULT_QUEUE_CONFIG: grid 07:15/10:15/13:15/16:45/
//    20:15, gapMinutes 120, dailyCap null, staggerMinutes
//    20, timezone 'America/Denver'
//  - validateQueueConfig(config) -> { ok, errors }: grid of
//    >= 1 valid HH:MM, gap > 0, cap null or positive int,
//    stagger >= 0; every invalid field named
//  - nextQueueSlot({ config, existing, after,
//    staggerOffsetMinutes }) -> Date: first grid candidate
//    (+ offset) at/after `after`, >= gap from EVERY existing
//    post, inside the day's cap; rolls day by day; throws
//    when nothing is free within 15 days
//  - assignQueueSet({ config, channels, after })
//    -> [{ id, date }]: one slot per channel; the lead takes
//    its next slot, each follower is searched with an
//    offset of position x staggerMinutes; a channel's own
//    existing posts include the legs already assigned to it
//    in this call (a chain is ONE assignment — one entry
//    per channel, however many messages it carries)
'use strict';

const {
  DEFAULT_QUEUE_CONFIG,
  validateQueueConfig,
  nextQueueSlot,
  assignQueueSet,
} = require('../../utils/postizQueueGuardrail');

// naive channel-local wall clock, the slots.py semantics
function at(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

function hm(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

describe('postizQueueGuardrail — Postiz queue-mode slot assignment (US-145)', () => {
  test('QG-a the defaults are the Rule 29 guardrail values', () => {
    expect(DEFAULT_QUEUE_CONFIG.grid).toEqual(['07:15', '10:15', '13:15', '16:45', '20:15']);
    expect(DEFAULT_QUEUE_CONFIG.gapMinutes).toBe(120);
    expect(DEFAULT_QUEUE_CONFIG.dailyCap).toBeNull();
    expect(DEFAULT_QUEUE_CONFIG.staggerMinutes).toBe(20);
    expect(DEFAULT_QUEUE_CONFIG.timezone).toBe('America/Denver');
  });

  test('QG-b a queued post takes the next grid slot at or after the requested time', () => {
    const slot = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [],
      after: at('2026-12-01', '09:00'),
    });
    expect(hm(slot)).toBe('2026-12-01 10:15');
    const early = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [],
      after: at('2026-12-01', '06:00'),
    });
    expect(hm(early)).toBe('2026-12-01 07:15');
  });

  test('QG-c the minimum gap pushes a post to a later grid slot', () => {
    const slot = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [at('2026-12-01', '10:15')],
      after: at('2026-12-01', '09:00'),
    });
    expect(hm(slot)).toBe('2026-12-01 13:15');
    // an off-grid existing post blocks by the same gap: a
    // post at 09:00 kills 07:15 (105 min) and 10:15 (75 min)
    const offGrid = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [at('2026-12-01', '09:00')],
      after: at('2026-12-01', '06:00'),
    });
    expect(hm(offGrid)).toBe('2026-12-01 13:15');
  });

  test('QG-d a day with no valid slot rolls to the next day, never an off-grid squeeze-in', () => {
    const slot = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [
        at('2026-12-01', '07:15'),
        at('2026-12-01', '10:15'),
        at('2026-12-01', '13:15'),
        at('2026-12-01', '16:45'),
        at('2026-12-01', '20:15'),
      ],
      after: at('2026-12-01', '06:00'),
    });
    expect(hm(slot)).toBe('2026-12-02 07:15');
    expect(DEFAULT_QUEUE_CONFIG.grid).toContain(hm(slot).slice(11));
  });

  test('QG-e a set fans out with the stagger, one slot per channel', () => {
    const legs = assignQueueSet({
      config: DEFAULT_QUEUE_CONFIG,
      channels: [
        { id: 'facebook', existing: [] },
        { id: 'instagram', existing: [] },
        { id: 'threads', existing: [] },
      ],
      after: at('2026-12-01', '09:00'),
    });
    expect(legs.map((l) => l.id)).toEqual(['facebook', 'instagram', 'threads']);
    expect(hm(legs[0].date)).toBe('2026-12-01 10:15');
    expect(hm(legs[1].date)).toBe('2026-12-01 10:35');
    expect(hm(legs[2].date)).toBe('2026-12-01 10:55');
  });

  test('QG-f a configured daily cap rolls the extra post; no cap means grid and gap alone bound the day', () => {
    const capped = { ...DEFAULT_QUEUE_CONFIG, dailyCap: 2 };
    const slot = nextQueueSlot({
      config: capped,
      existing: [at('2026-12-01', '07:15'), at('2026-12-01', '13:15')],
      after: at('2026-12-01', '06:00'),
    });
    expect(hm(slot)).toBe('2026-12-02 07:15');
    // same channel, no cap configured: the free 10:15 slot
    // (180 min clear of both neighbours) is assignable —
    // volume alone never refuses a post
    const uncapped = nextQueueSlot({
      config: DEFAULT_QUEUE_CONFIG,
      existing: [at('2026-12-01', '07:15'), at('2026-12-01', '13:15')],
      after: at('2026-12-01', '06:00'),
    });
    expect(hm(uncapped)).toBe('2026-12-01 10:15');
  });

  test('QG-g one assignment per channel however long the chain: legs assigned in the same call count as existing', () => {
    // the same channel twice in one set (a chain posts as a
    // single assignment, but two queue calls in one batch
    // must still respect each other)
    const legs = assignQueueSet({
      config: DEFAULT_QUEUE_CONFIG,
      channels: [
        { id: 'threads', existing: [] },
        { id: 'threads', existing: [] },
      ],
      after: at('2026-12-01', '09:00'),
    });
    expect(legs.length).toBe(2);
    expect(hm(legs[0].date)).toBe('2026-12-01 10:15');
    // second leg: stagger offset 20 min, and >= 2h after the
    // first leg -> 13:15 + 20
    expect(hm(legs[1].date)).toBe('2026-12-01 13:35');
  });

  test('QG-h configuration governs: a changed grid changes the next assignment, no code change', () => {
    const custom = { ...DEFAULT_QUEUE_CONFIG, grid: ['08:00', '12:00', '18:00'] };
    const slot = nextQueueSlot({
      config: custom,
      existing: [],
      after: at('2026-12-01', '09:00'),
    });
    expect(hm(slot)).toBe('2026-12-01 12:00');
  });

  test('QG-i an invalid configuration fails validation naming each bad field', () => {
    const v = validateQueueConfig({ grid: ['25:99'], gapMinutes: 0, dailyCap: -1, staggerMinutes: -5 });
    expect(v.ok).toBe(false);
    expect(v.errors.join(' ')).toMatch(/grid/);
    expect(v.errors.join(' ')).toMatch(/gapMinutes/);
    expect(v.errors.join(' ')).toMatch(/dailyCap/);
    expect(v.errors.join(' ')).toMatch(/staggerMinutes/);
    const ok = validateQueueConfig(DEFAULT_QUEUE_CONFIG);
    expect(ok.ok).toBe(true);
    expect(ok.errors).toEqual([]);
    expect(() =>
      nextQueueSlot({ config: { grid: [] }, existing: [], after: at('2026-12-01', '09:00') })
    ).toThrow();
  });
});
