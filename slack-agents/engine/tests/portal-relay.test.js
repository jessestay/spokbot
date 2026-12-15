// portal-relay.test.js — US-FW-128 (registry US-208):
// Official-portal relay: read the actual contents, relay
// what the owner needs.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/portalRelay.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. The
// Muse operation signs into the owner's official portals,
// reads the actual contents of each new item, and relays what
// he needs to see — never a notice reported as contents, never
// an invented deadline, and never an assertion in his name
// built on an unverified fact.
//
// The contract pinned here (all pure / fake data; no network):
//  - relayContents({ notice, contents }) ->
//      { relayed: false, reason: 'contents_unread' } when
//        contents is null (the item was not read);
//      { relayed: true, summary } when contents was read, with
//        summary carrying the contents' title and actionNeeded,
//        and summary.dueDate equal to the contents' stated date
//        or null when the contents state none — a deadline is
//        never invented
//  - checkAssertion({ claim, evidence }) ->
//      { allowed: false, reason: 'unverified_fact' } when
//        evidence is missing, unverified, or does not support
//        the claim;
//      { allowed: true } only when evidence is
//        { verified: true, supportsClaim: true }
'use strict';

const {
  relayContents,
  checkAssertion,
} = require('../../utils/portalRelay');

const NOTICE = { portal: 'case-portal', itemId: 'item-42', receivedAt: '2026-12-11' };

describe('portalRelay — read the contents, relay the need (US-208)', () => {
  test('PR-a an unread item is never relayed as its contents', () => {
    const res = relayContents({ notice: NOTICE, contents: null });
    expect(res).toEqual({ relayed: false, reason: 'contents_unread' });
  });

  test('PR-b read contents are relayed with a summary naming what the owner needs to see', () => {
    const contents = {
      title: 'Hearing notice for January review',
      actionNeeded: 'Review the attached schedule before the review date',
      dueDate: '2027-01-12',
    };
    const res = relayContents({ notice: NOTICE, contents });
    expect(res.relayed).toBe(true);
    expect(res.summary.title).toBe('Hearing notice for January review');
    expect(res.summary.actionNeeded).toBe('Review the attached schedule before the review date');
  });

  test('PR-c a date the contents state is carried exactly', () => {
    const contents = { title: 'Filing posted', actionNeeded: 'Read the filing', dueDate: '2026-12-20' };
    const res = relayContents({ notice: NOTICE, contents });
    expect(res.summary.dueDate).toBe('2026-12-20');
  });

  test('PR-d contents with no date produce a summary with dueDate null — no invented deadline', () => {
    const contents = { title: 'Message posted', actionNeeded: 'Read the message' };
    const res = relayContents({ notice: NOTICE, contents });
    expect(res.relayed).toBe(true);
    expect(res.summary.dueDate).toBeNull();
  });

  test('PR-e an assertion with no evidence is blocked as unverified_fact', () => {
    const res = checkAssertion({ claim: 'The other party violated the schedule rule', evidence: null });
    expect(res).toEqual({ allowed: false, reason: 'unverified_fact' });
  });

  test('PR-f evidence that does not establish the fact blocks the assertion', () => {
    const unverified = checkAssertion({
      claim: 'The other party violated the schedule rule',
      evidence: { verified: false, supportsClaim: true },
    });
    expect(unverified).toEqual({ allowed: false, reason: 'unverified_fact' });
    const contradicting = checkAssertion({
      claim: 'The other party violated the schedule rule',
      evidence: { verified: true, supportsClaim: false },
    });
    expect(contradicting).toEqual({ allowed: false, reason: 'unverified_fact' });
  });

  test('PR-g verified evidence that supports the claim allows the assertion', () => {
    const res = checkAssertion({
      claim: 'The other party violated the schedule rule',
      evidence: { verified: true, supportsClaim: true },
    });
    expect(res).toEqual({ allowed: true });
  });
});
