// postizQueueGuardrail.js — US-FW-065 (registry US-145):
// the queue-assignment algorithm for Postiz queue mode.
//
// When a post is queued (no explicit date), the publish
// date is the next slot on the channel's grid that respects
// a hard minimum gap from the channel's other posts, the
// channel's daily cap when one is configured, and — for a
// multi-channel set — a stagger across the legs. This is
// the master posting guardrail (Standing Rule 29) as an
// algorithm: the same rules the external slot ledger
// (posting-slots/slots.py) enforces by hand today.
//
// This module is the CONTRACT. The Postiz patch
// (patches/postiz-queue-guardrail/) implements the identical
// algorithm in TypeScript inside Postiz, so the crew's own
// tooling and a patched Postiz can never drift apart on
// what "the next slot" means.
//
// Times here are channel-local wall clock (naive Dates, the
// slots.py semantics); the Postiz implementation resolves
// the channel's IANA timezone to instants at its boundary.
//
// Jesse's capacity rule (2026-11-30, later the same day the
// guardrail was ordered): no fixed daily cap — "there can
// never be too much as long as we're consistent and spread
// out through the day." dailyCap therefore defaults to
// null; the grid and the gap bound the day. A channel may
// still configure a cap, and it is honored when set.
'use strict';

const DEFAULT_QUEUE_CONFIG = {
  grid: ['07:15', '10:15', '13:15', '16:45', '20:15'],
  gapMinutes: 120,
  dailyCap: null,
  staggerMinutes: 20,
  timezone: 'America/Denver',
};

const GRID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_DAYS = 15;

function validateQueueConfig(config) {
  const errors = [];
  if (!config || typeof config !== 'object') {
    return { ok: false, errors: ['config: a queue configuration object is required'] };
  }
  if (
    !Array.isArray(config.grid) ||
    config.grid.length === 0 ||
    !config.grid.every((t) => typeof t === 'string' && GRID_TIME.test(t))
  ) {
    errors.push('grid: must be a non-empty array of HH:MM times');
  }
  if (!(typeof config.gapMinutes === 'number' && config.gapMinutes > 0)) {
    errors.push('gapMinutes: must be a positive number of minutes');
  }
  if (
    !(
      config.dailyCap === null ||
      config.dailyCap === undefined ||
      (Number.isInteger(config.dailyCap) && config.dailyCap > 0)
    )
  ) {
    errors.push('dailyCap: must be null (no cap) or a positive integer');
  }
  if (!(typeof config.staggerMinutes === 'number' && config.staggerMinutes >= 0)) {
    errors.push('staggerMinutes: must be a non-negative number of minutes');
  }
  return { ok: errors.length === 0, errors };
}

function withDefaults(config) {
  return { ...DEFAULT_QUEUE_CONFIG, ...(config || {}) };
}

function dayOf(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function gapOk(existing, candidate, gapMinutes) {
  const gapMs = gapMinutes * 60 * 1000;
  return existing.every((e) => Math.abs(candidate.getTime() - e.getTime()) >= gapMs);
}

function capOk(config, existing, candidate) {
  if (config.dailyCap === null || config.dailyCap === undefined) {
    return true;
  }
  const count = existing.filter((e) => sameDay(e, candidate)).length;
  return count < config.dailyCap;
}

// The next queue slot for ONE channel.
//   config: queue configuration (defaults fill any gaps)
//   existing: Date[] of the channel's already-scheduled posts
//   after: earliest acceptable time (channel-local)
//   staggerOffsetMinutes: this leg's set offset (position x stagger)
// Returns a Date on the grid (+ offset). Throws when the
// configuration is invalid or nothing is free in MAX_DAYS.
function nextQueueSlot({ config, existing = [], after, staggerOffsetMinutes = 0 } = {}) {
  const cfg = withDefaults(config);
  const v = validateQueueConfig(cfg);
  if (!v.ok) {
    throw new TypeError(`invalid queue configuration: ${v.errors.join('; ')}`);
  }
  if (!(after instanceof Date)) {
    throw new TypeError('nextQueueSlot: `after` (a Date) is required');
  }
  const taken = [...existing];
  const firstDay = dayOf(after);
  for (let d = 0; d < MAX_DAYS; d++) {
    const day = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + d);
    for (const t of cfg.grid) {
      const [hh, mm] = t.split(':').map(Number);
      const candidate = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        hh,
        mm + staggerOffsetMinutes
      );
      if (candidate < after) {
        continue;
      }
      if (!capOk(cfg, taken, candidate)) {
        continue;
      }
      if (!gapOk(taken, candidate, cfg.gapMinutes)) {
        continue;
      }
      return candidate;
    }
  }
  throw new Error(`no free queue slot in the next ${MAX_DAYS} days`);
}

// Assign one slot per channel of a set, in order. Legs
// already assigned in this call count as existing posts for
// their channel, so two legs on the same channel still
// respect the gap from each other. A channel entry is one
// assignment however many messages its post carries — a
// chain consumes exactly one slot.
function assignQueueSet({ config, channels, after } = {}) {
  const cfg = withDefaults(config);
  const v = validateQueueConfig(cfg);
  if (!v.ok) {
    throw new TypeError(`invalid queue configuration: ${v.errors.join('; ')}`);
  }
  if (!Array.isArray(channels) || channels.length === 0) {
    throw new TypeError('assignQueueSet: `channels` (a non-empty array) is required');
  }
  const pools = new Map();
  const legs = [];
  channels.forEach((channel, position) => {
    if (!pools.has(channel.id)) {
      pools.set(channel.id, [...(channel.existing || [])]);
    }
    const pool = pools.get(channel.id);
    const date = nextQueueSlot({
      config: cfg,
      existing: pool,
      after,
      staggerOffsetMinutes: position * cfg.staggerMinutes,
    });
    pool.push(date);
    legs.push({ id: channel.id, date });
  });
  return legs;
}

module.exports = {
  DEFAULT_QUEUE_CONFIG,
  validateQueueConfig,
  nextQueueSlot,
  assignQueueSet,
};
