// dispatch-evidence.test.js — US-FW-111 (registry US-191):
// Scheduled dispatch evidence: a scheduled post that did not
// fire is detected, never silently lost.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/dispatchEvidence.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// verifies scheduled posts against what actually published and
// raises a same-day defect for a slot that produced nothing;
// Spokbot has no such evidence check yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - checkDispatches(reservations, evidence) -> one result per
//      reservation, { reservationId, channel, status }, status
//      'fired' | 'cancelled' | 'pending' | 'empty'; matching is
//      by the reservation's own postRef and channel together,
//      never by approximate time alone
//  - summarizeDispatchCheck(results) -> { fired, empty,
//      pending, cancelled, alarm }, alarm true exactly when
//      empty > 0
'use strict';

const {
  checkDispatches,
  summarizeDispatchCheck,
} = require('../../utils/dispatchEvidence');

const PAST = '2026-12-01T15:15:00.000Z';
const FUTURE = '2999-01-01T15:15:00.000Z';

describe('dispatchEvidence — scheduled posts reconciled against evidence (US-191)', () => {
  test('DE-a a reservation whose own post and channel appear in evidence is fired', () => {
    const results = checkDispatches(
      [{ id: 'res-1', channel: 'owner-feed', postRef: 'post-abc', scheduledFor: PAST, status: 'scheduled' }],
      [{ channel: 'owner-feed', postRef: 'post-abc', publishedAt: PAST }],
    );
    expect(results).toEqual([
      { reservationId: 'res-1', channel: 'owner-feed', status: 'fired' },
    ]);
  });

  test('DE-b a reservation the owner cancelled is cancelled, past or not', () => {
    const results = checkDispatches(
      [
        { id: 'res-2', channel: 'owner-feed', postRef: 'post-def', scheduledFor: PAST, status: 'cancelled' },
        { id: 'res-3', channel: 'owner-feed', postRef: 'post-ghi', scheduledFor: FUTURE, status: 'cancelled' },
      ],
      [],
    );
    expect(results.map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
  });

  test('DE-c a reservation whose time has not yet come is pending', () => {
    const results = checkDispatches(
      [{ id: 'res-4', channel: 'owner-feed', postRef: 'post-jkl', scheduledFor: FUTURE, status: 'scheduled' }],
      [],
    );
    expect(results[0].status).toBe('pending');
  });

  test('DE-d a past reservation with no matching post is empty', () => {
    const results = checkDispatches(
      [{ id: 'res-5', channel: 'owner-feed', postRef: 'post-mno', scheduledFor: PAST, status: 'scheduled' }],
      [],
    );
    expect(results).toEqual([
      { reservationId: 'res-5', channel: 'owner-feed', status: 'empty' },
    ]);
  });

  test('DE-e a different post at the same time on the same channel does not make a reservation fired', () => {
    const results = checkDispatches(
      [{ id: 'res-6', channel: 'owner-feed', postRef: 'post-pqr', scheduledFor: PAST, status: 'scheduled' }],
      [{ channel: 'owner-feed', postRef: 'post-other', publishedAt: PAST }],
    );
    expect(results[0].status).toBe('empty');
    const otherChannel = checkDispatches(
      [{ id: 'res-7', channel: 'owner-feed', postRef: 'post-stu', scheduledFor: PAST, status: 'scheduled' }],
      [{ channel: 'other-channel', postRef: 'post-stu', publishedAt: PAST }],
    );
    expect(otherChannel[0].status).toBe('empty');
  });

  test('DE-f the summary counts each status and alarms exactly when an empty exists', () => {
    const results = checkDispatches(
      [
        { id: 'res-8', channel: 'owner-feed', postRef: 'post-1', scheduledFor: PAST, status: 'scheduled' },
        { id: 'res-9', channel: 'crew-feed', postRef: 'post-2', scheduledFor: PAST, status: 'scheduled' },
        { id: 'res-10', channel: 'owner-feed', postRef: 'post-3', scheduledFor: FUTURE, status: 'scheduled' },
        { id: 'res-11', channel: 'owner-feed', postRef: 'post-4', scheduledFor: PAST, status: 'cancelled' },
      ],
      [{ channel: 'owner-feed', postRef: 'post-1', publishedAt: PAST }],
    );
    const summary = summarizeDispatchCheck(results);
    expect(summary).toEqual({
      fired: 1, empty: 1, pending: 1, cancelled: 1, alarm: true,
    });
    const emptyResult = results.find((r) => r.status === 'empty');
    expect(emptyResult.channel).toBe('crew-feed');
    expect(summarizeDispatchCheck([
      { reservationId: 'x', channel: 'owner-feed', status: 'fired' },
    ]).alarm).toBe(false);
  });
});
