// calendar-sync.test.js — US-FW-108 (registry US-188):
// Calendar management and cross-system sync with a
// protected-calendar guard: sync never writes to the one
// calendar the owner marked as not-to-be-synced, and a
// credential failure classifies distinctly from a transient
// one so it is surfaced the same day.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/calendarSync.js, does NOT exist yet —
// this suite is RED until it lands.
//
// The contract pinned here (all pure / fake data; no network):
//  - isForbiddenCalendar(calendar, forbidden) -> true when the
//      calendar's id is in forbidden.ids OR its name matches
//      any pattern in forbidden.namePatterns (regular
//      expressions); false otherwise
//  - planSync(events, existing, { forbidden }) ->
//      { create, update, skip, blocked }: an event whose
//      target calendar is forbidden lands in blocked and never
//      in create/update; an event already present unchanged
//      (same id, same title and start) lands in skip; a
//      changed event lands in update; a new event lands in
//      create. Events carry calendarId and calendarName for
//      their target calendar.
//  - classifySyncFailure(error) -> 'auth' for credential/OAuth
//      errors (expired or invalid token), 'transient' for
//      network/5xx style failures, 'unknown' otherwise
'use strict';

const {
  isForbiddenCalendar,
  planSync,
  classifySyncFailure,
} = require('../../utils/calendarSync');

const FORBIDDEN = {
  ids: ['cal-protected-1'],
  namePatterns: [/do not sync/i, /off-limits/i],
};

const evt = (id, fields) => Object.assign(
  { id, calendarId: 'cal-main', calendarName: 'Main', title: 'Event', start: 1000 },
  fields,
);

describe('calendarSync — calendar sync with a protected-calendar guard (US-188)', () => {
  test('CS-a a calendar on the forbidden id list is forbidden', () => {
    expect(isForbiddenCalendar(
      { id: 'cal-protected-1', name: 'Anything' }, FORBIDDEN,
    )).toBe(true);
  });

  test('CS-b a calendar matching a forbidden name pattern is forbidden, others are not', () => {
    expect(isForbiddenCalendar(
      { id: 'cal-other', name: 'Personal — Do Not Sync' }, FORBIDDEN,
    )).toBe(true);
    expect(isForbiddenCalendar(
      { id: 'cal-main', name: 'Main' }, FORBIDDEN,
    )).toBe(false);
  });

  test('CS-c an event aimed at a forbidden calendar is blocked, never created or updated', () => {
    const byId = evt('e1', { calendarId: 'cal-protected-1', calendarName: 'Protected' });
    const byName = evt('e2', { calendarId: 'cal-x', calendarName: 'Off-Limits Archive' });
    const changedForbidden = evt('e3', {
      calendarId: 'cal-protected-1', calendarName: 'Protected', title: 'Changed',
    });
    const existing = [evt('e3', { calendarId: 'cal-protected-1', calendarName: 'Protected' })];
    const plan = planSync([byId, byName, changedForbidden], existing, { forbidden: FORBIDDEN });
    expect(plan.blocked.map((e) => e.id)).toEqual(expect.arrayContaining(['e1', 'e2', 'e3']));
    expect(plan.create.map((e) => e.id)).not.toContain('e1');
    expect(plan.update.map((e) => e.id)).not.toContain('e3');
  });

  test('CS-d an event already present unchanged is skipped', () => {
    const unchanged = evt('e1', { title: 'Standup', start: 2000 });
    const plan = planSync([unchanged], [evt('e1', { title: 'Standup', start: 2000 })],
      { forbidden: FORBIDDEN });
    expect(plan.skip.map((e) => e.id)).toEqual(['e1']);
    expect(plan.create).toEqual([]);
    expect(plan.update).toEqual([]);
  });

  test('CS-e a changed event updates and a new event creates', () => {
    const changed = evt('e1', { title: 'Standup moved', start: 3000 });
    const fresh = evt('e2', { title: 'New booking', start: 4000 });
    const plan = planSync([changed, fresh], [evt('e1', { title: 'Standup', start: 2000 })],
      { forbidden: FORBIDDEN });
    expect(plan.update.map((e) => e.id)).toEqual(['e1']);
    expect(plan.create.map((e) => e.id)).toEqual(['e2']);
    expect(plan.skip).toEqual([]);
    expect(plan.blocked).toEqual([]);
  });

  test('CS-f a credential or OAuth failure classifies as auth', () => {
    expect(classifySyncFailure(new Error('OAuth token expired'))).toBe('auth');
    expect(classifySyncFailure(new Error('invalid_grant: token revoked'))).toBe('auth');
    expect(classifySyncFailure(
      Object.assign(new Error('Unauthorized'), { status: 401 }),
    )).toBe('auth');
  });

  test('CS-g a network or 5xx failure classifies as transient, anything else unknown', () => {
    expect(classifySyncFailure(
      Object.assign(new Error('Service Unavailable'), { status: 503 }),
    )).toBe('transient');
    expect(classifySyncFailure(new Error('socket hang up'))).toBe('transient');
    expect(classifySyncFailure(new Error('calendar moved permanently'))).toBe('unknown');
  });
});
