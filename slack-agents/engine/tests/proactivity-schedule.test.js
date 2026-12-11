// proactivity-schedule.test.js — US-FW-071 (registry US-151):
// the proactivity sweep is scheduled work, not a library.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/proactivitySchedule.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: persona campaign rows #25 (proactive initiative) and
// #2 (proactive check-in), both scored
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-12-01. The
// sweep mechanism (engine/proactivitySweep.js) is real and its
// suites pass, but it appears in no schedule — not in
// engine/schedules.json, no cron, no systemd timer — no
// proactivity-sweeps.json state exists in staging, and the
// staging poller log contains zero PROACTIVITY SWEEP
// directives. The capability is a library, not a behavior.
//
// The contract pinned here (all pure; no network, no fs):
//  - SWEEP_SCHEDULE_ID -> 'proactivity-sweep'
//  - buildSweepScheduleEntry() -> manifest entry {id, cadence
//      daily, command running engine/proactivitySweep.js}
//  - findScheduleGaps(manifest) -> [] for a correct manifest;
//      names the gap when the entry is missing or its command
//      does not run the sweep script
//  - isSweepDue(state, day) -> never run: due; ran that Denver
//      day: not due; last run an earlier day: due
//  - buildTimerSpec(entry) -> {unit, onCalendar (daily),
//      command: entry.command}
'use strict';

const {
  SWEEP_SCHEDULE_ID,
  buildSweepScheduleEntry,
  findScheduleGaps,
  isSweepDue,
  buildTimerSpec,
} = require('../../utils/proactivitySchedule');

describe('proactivitySchedule — the sweep is scheduled work (US-151)', () => {
  test('PS-a the sweep schedule id is stable', () => {
    expect(SWEEP_SCHEDULE_ID).toBe('proactivity-sweep');
  });

  test('PS-b the built entry carries the sweep id and a daily cadence', () => {
    const entry = buildSweepScheduleEntry();
    expect(entry.id).toBe(SWEEP_SCHEDULE_ID);
    expect(String(entry.cadence)).toMatch(/^(1d|daily|24h)$/i);
  });

  test('PS-c the built entry command runs the existing sweep script', () => {
    const entry = buildSweepScheduleEntry();
    expect(entry.command).toContain('engine/proactivitySweep.js');
  });

  test('PS-d a manifest declaring a correct sweep entry reports no sweep gap', () => {
    const manifest = { schedules: [{ id: 'other', cadence: '1h', command: 'node engine/standup.js' }, buildSweepScheduleEntry()] };
    expect(findScheduleGaps(manifest)).toEqual([]);
  });

  test('PS-e a manifest with no sweep entry names the missing entry as a gap', () => {
    const manifest = { schedules: [{ id: 'hourly-standup', cadence: '1h', command: 'node engine/standup.js' }] };
    const gaps = findScheduleGaps(manifest);
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.join(' ')).toMatch(/proactivity-sweep/);
  });

  test('PS-f a sweep entry whose command does not run the sweep script is named as a gap', () => {
    const manifest = { schedules: [{ id: SWEEP_SCHEDULE_ID, cadence: '1d', command: 'node engine/standup.js' }] };
    const gaps = findScheduleGaps(manifest);
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.join(' ')).toMatch(/proactivitySweep/);
  });

  test('PS-g a sweep that has never run is due', () => {
    expect(isSweepDue(null, '2026-12-01')).toBe(true);
    expect(isSweepDue({}, '2026-12-01')).toBe(true);
  });

  test('PS-h a sweep that already ran that Denver day is not due again', () => {
    expect(isSweepDue({ lastRunDay: '2026-12-01' }, '2026-12-01')).toBe(false);
  });

  test('PS-i a sweep last run on an earlier day is due, and the timer spec is built from the entry', () => {
    expect(isSweepDue({ lastRunDay: '2026-11-30' }, '2026-12-01')).toBe(true);
    const entry = buildSweepScheduleEntry();
    const spec = buildTimerSpec(entry);
    expect(spec.unit).toMatch(/proactivity-sweep/);
    expect(String(spec.onCalendar)).toMatch(/daily/i);
    expect(spec.command).toBe(entry.command);
  });
});
