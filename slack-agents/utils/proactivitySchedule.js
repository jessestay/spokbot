'use strict';
// proactivitySchedule.js — US-FW-071 (registry US-151)
// The proactivity sweep is scheduled work, not a library.
// Pure contract layer: manifest entry, gap detection, due-ness, timer spec.
const SWEEP_SCHEDULE_ID = 'proactivity-sweep';
const SWEEP_SCRIPT = 'engine/proactivitySweep.js';

function buildSweepScheduleEntry() {
  return {
    id: SWEEP_SCHEDULE_ID,
    title: 'Daily proactivity sweep',
    cadence: '1d',
    command: 'cd ~/workspace/macf/slack-agents && node engine/proactivitySweep.js',
    critical: false,
    owner: 'goal:macf-public-launch-and-llm-agnostic-configurability',
    purpose: 'Posts one daily proactivity sweep directive per agent through the normal directive path, so Bots offer work, flag problems, and follow up unprompted instead of only waiting to be tasked.',
  };
}

function schedulesOf(manifest) {
  if (!manifest) return [];
  if (Array.isArray(manifest)) return manifest;
  if (Array.isArray(manifest.schedules)) return manifest.schedules;
  return [];
}

function findScheduleGaps(manifest) {
  const schedules = schedulesOf(manifest);
  const entry = schedules.find((s) => s && s.id === SWEEP_SCHEDULE_ID);
  if (!entry) {
    return [`missing schedule entry: ${SWEEP_SCHEDULE_ID} (daily proactivity sweep is not declared in the schedule manifest)`];
  }
  if (!entry.command || !String(entry.command).includes(SWEEP_SCRIPT)) {
    return [`${SWEEP_SCHEDULE_ID} schedule entry command does not run ${SWEEP_SCRIPT}: ${entry.command || '(no command)'}`];
  }
  return [];
}

function lastRunDayOf(state) {
  if (!state || typeof state !== 'object') return null;
  if (typeof state.lastRunDay === 'string' && state.lastRunDay) return state.lastRunDay;
  if (typeof state.day === 'string' && state.day) return state.day;
  if (typeof state.lastRun === 'string' && state.lastRun) return state.lastRun.slice(0, 10);
  // proactivitySweep.js state shape: { agentId: { day, ts } }
  const days = Object.values(state)
    .filter((v) => v && typeof v === 'object' && typeof v.day === 'string')
    .map((v) => v.day)
    .sort();
  return days.length ? days[days.length - 1] : null;
}

function isSweepDue(state, day) {
  if (!day) return true;
  const last = lastRunDayOf(state);
  if (!last) return true;
  return last < day;
}

function buildTimerSpec(entry) {
  const e = entry || buildSweepScheduleEntry();
  return {
    unit: `${SWEEP_SCHEDULE_ID}.timer`,
    service: `${SWEEP_SCHEDULE_ID}.service`,
    onCalendar: 'daily',
    command: e.command,
  };
}

module.exports = {
  SWEEP_SCHEDULE_ID,
  buildSweepScheduleEntry,
  findScheduleGaps,
  isSweepDue,
  buildTimerSpec,
};
