// engagement-session.test.js — US-FW-110 (registry US-190):
// Social engagement sessions run with study-first discipline,
// caps, and safety stops.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/engagementSession.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// runs engagement under caps, pacing, hard safety stops, and
// read-back-verified counting; Spokbot has no such module yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - planSessionActions({ caps, done, candidates }) -> planned
//      actions, never exceeding cap minus done for any type;
//      a type whose cap is already hit appears zero times;
//      caps.minGapSeconds is pacing config, not an action type;
//      each action is its candidate plus offsetSeconds, first
//      at 0, each later one at least minGapSeconds after the last
//  - evaluateSessionEvent(event) -> 'stop' for a platform
//      warning, lock notice, rate-limit message, CAPTCHA, or
//      verification demand; 'continue' otherwise
//  - countVerifiedActions(actions) -> { count, unverified }:
//      only verified: true actions count; the rest are
//      recorded as unverified and never counted
'use strict';

const {
  planSessionActions,
  evaluateSessionEvent,
  countVerifiedActions,
} = require('../../utils/engagementSession');

describe('engagementSession — capped, paced, safety-stopped sessions (US-190)', () => {
  test('ES-a a planned session never exceeds the remaining count for any action type', () => {
    const plan = planSessionActions({
      caps: { like: 3, follow: 2, minGapSeconds: 30 },
      done: { like: 1, follow: 0 },
      candidates: [
        { type: 'like', target: 'post-1' },
        { type: 'like', target: 'post-2' },
        { type: 'like', target: 'post-3' },
        { type: 'follow', target: 'acct-1' },
        { type: 'follow', target: 'acct-2' },
        { type: 'follow', target: 'acct-3' },
      ],
    });
    expect(plan.filter((a) => a.type === 'like')).toHaveLength(2);
    expect(plan.filter((a) => a.type === 'follow')).toHaveLength(2);
    expect(plan).toHaveLength(4);
  });

  test('ES-b a cap already hit contributes zero actions of that type', () => {
    const plan = planSessionActions({
      caps: { like: 2, reply: 1, minGapSeconds: 30 },
      done: { like: 2, reply: 0 },
      candidates: [
        { type: 'like', target: 'post-1' },
        { type: 'like', target: 'post-2' },
        { type: 'reply', target: 'post-3' },
      ],
    });
    expect(plan.filter((a) => a.type === 'like')).toHaveLength(0);
    expect(plan.filter((a) => a.type === 'reply')).toHaveLength(1);
  });

  test('ES-c planned actions are paced at or after the minimum gap', () => {
    const plan = planSessionActions({
      caps: { like: 5, minGapSeconds: 45 },
      done: { like: 0 },
      candidates: [
        { type: 'like', target: 'post-1' },
        { type: 'like', target: 'post-2' },
        { type: 'like', target: 'post-3' },
      ],
    });
    expect(plan).toHaveLength(3);
    expect(plan[0].offsetSeconds).toBe(0);
    for (let i = 1; i < plan.length; i += 1) {
      expect(plan[i].offsetSeconds - plan[i - 1].offsetSeconds)
        .toBeGreaterThanOrEqual(45);
    }
  });

  test('ES-d platform safety signals evaluate to stop', () => {
    expect(evaluateSessionEvent({ type: 'platform_warning' })).toBe('stop');
    expect(evaluateSessionEvent({ text: 'Your account has been locked' })).toBe('stop');
    expect(evaluateSessionEvent({ message: 'Rate limit reached, slow down' })).toBe('stop');
    expect(evaluateSessionEvent({ type: 'captcha_challenge' })).toBe('stop');
    expect(evaluateSessionEvent({ text: 'Please complete verification to continue' })).toBe('stop');
    expect(evaluateSessionEvent('Account warning: unusual activity detected')).toBe('stop');
  });

  test('ES-e ordinary session events evaluate to continue', () => {
    expect(evaluateSessionEvent({ type: 'post_published' })).toBe('continue');
    expect(evaluateSessionEvent({ text: 'Your post was shared' })).toBe('continue');
    expect(evaluateSessionEvent({ type: 'session_started' })).toBe('continue');
  });

  test('ES-f only read-back-verified actions are counted, the rest are unverified', () => {
    const res = countVerifiedActions([
      { type: 'like', target: 'post-1', verified: true },
      { type: 'follow', target: 'acct-1', verified: true },
      { type: 'reply', target: 'post-2', verified: false },
      { type: 'like', target: 'post-3' },
    ]);
    expect(res.count).toBe(2);
    expect(res.unverified).toBe(2);
  });
});
