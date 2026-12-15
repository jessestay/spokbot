// site-operations.test.js — US-FW-124 (registry US-204):
// Site operations: daily traverse, health, and a backup that
// has been restore-tested.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/siteOperations.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. The
// Muse operation traverses the owner's site daily, treats any
// outage as a code-red incident, and counts a backup as real
// only once a restore test has succeeded.
//
// The contract pinned here (all pure / fake data; no network):
//  - evaluateTraverse(pages) with pages
//      { page, loaded, expectedMarkers, foundMarkers } ->
//      { healthy, gaps }; a page counts only when it loaded
//      AND every expected marker was found; each other page
//      yields a gap { page, missing } with 'load' for a page
//      that did not load plus each missing marker
//  - planBackup({ backups, now, keepCount, restoreTestedAt })
//      with backups { id, createdAt } ->
//      { ok, problems, outsideRetention }; problems include
//      'stale' (newest backup older than a day, or none),
//      'never_restore_tested' (restoreTestedAt null), and
//      'over_retention' with outsideRetention naming the ids
//      outside the keep window — data, never a deletion
//  - classifySiteIncident({ reachable, httpStatus, degradedPages }) ->
//      'code_red' when unreachable or status >= 500;
//      'gap' for a degraded page or non-OK status below 500;
//      'ok' when reachable, 200, and nothing degraded
'use strict';

const {
  evaluateTraverse,
  planBackup,
  classifySiteIncident,
} = require('../../utils/siteOperations');

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;
const healthyPage = (page) => ({
  page, loaded: true, expectedMarkers: ['hero', 'footer'], foundMarkers: ['hero', 'footer'],
});

describe('siteOperations — traverse, backup, and incident class (US-204)', () => {
  test('SO-a a traverse where every page loaded with its markers is healthy with no gaps', () => {
    const res = evaluateTraverse([healthyPage('home'), healthyPage('about')]);
    expect(res.healthy).toBe(true);
    expect(res.gaps).toEqual([]);
  });

  test('SO-b a missing content marker is a named gap for that page', () => {
    const res = evaluateTraverse([
      healthyPage('home'),
      { page: 'pricing', loaded: true, expectedMarkers: ['hero', 'plans'], foundMarkers: ['hero'] },
    ]);
    expect(res.healthy).toBe(false);
    expect(res.gaps).toEqual([{ page: 'pricing', missing: ['plans'] }]);
  });

  test('SO-c a page that did not load is a named gap, never averaged away by healthy pages', () => {
    const res = evaluateTraverse([
      healthyPage('home'),
      healthyPage('about'),
      { page: 'checkout', loaded: false, expectedMarkers: ['cart'], foundMarkers: [] },
    ]);
    expect(res.healthy).toBe(false);
    expect(res.gaps).toHaveLength(1);
    expect(res.gaps[0].page).toBe('checkout');
    expect(res.gaps[0].missing).toContain('load');
  });

  test('SO-d a fresh, in-retention, restore-tested backup set is ok', () => {
    const res = planBackup({
      backups: [
        { id: 'b2', createdAt: NOW - 60 * 1000 },
        { id: 'b1', createdAt: NOW - 60 * 60 * 1000 },
      ],
      now: NOW,
      keepCount: 7,
      restoreTestedAt: NOW - DAY,
    });
    expect(res.ok).toBe(true);
    expect(res.problems).toEqual([]);
    expect(res.outsideRetention).toEqual([]);
  });

  test('SO-e a newest backup older than a day is stale', () => {
    const res = planBackup({
      backups: [{ id: 'b1', createdAt: NOW - DAY - 1 }],
      now: NOW,
      keepCount: 7,
      restoreTestedAt: NOW - DAY,
    });
    expect(res.ok).toBe(false);
    expect(res.problems).toContain('stale');
  });

  test('SO-f a backup set never restore-tested is flagged never_restore_tested', () => {
    const res = planBackup({
      backups: [{ id: 'b1', createdAt: NOW - 1000 }],
      now: NOW,
      keepCount: 7,
      restoreTestedAt: null,
    });
    expect(res.ok).toBe(false);
    expect(res.problems).toContain('never_restore_tested');
  });

  test('SO-g over-retention names the backups outside the keep window and deletes nothing', () => {
    const backups = [
      { id: 'b4', createdAt: NOW - 1000 },
      { id: 'b3', createdAt: NOW - 2000 },
      { id: 'b2', createdAt: NOW - 3000 },
      { id: 'b1', createdAt: NOW - 4000 },
    ];
    const res = planBackup({ backups, now: NOW, keepCount: 2, restoreTestedAt: NOW - DAY });
    expect(res.ok).toBe(false);
    expect(res.problems).toContain('over_retention');
    expect(res.outsideRetention).toEqual(['b2', 'b1']);
    expect(backups).toHaveLength(4);
  });

  test('SO-h no backups at all is stale', () => {
    const res = planBackup({ backups: [], now: NOW, keepCount: 7, restoreTestedAt: NOW - DAY });
    expect(res.ok).toBe(false);
    expect(res.problems).toContain('stale');
  });

  test('SO-i an unreachable site classifies as code_red', () => {
    expect(classifySiteIncident({ reachable: false, httpStatus: null, degradedPages: 0 })).toBe('code_red');
  });

  test('SO-j a server error status classifies as code_red', () => {
    expect(classifySiteIncident({ reachable: true, httpStatus: 503, degradedPages: 0 })).toBe('code_red');
  });

  test('SO-k a single degraded page classifies as gap', () => {
    expect(classifySiteIncident({ reachable: true, httpStatus: 200, degradedPages: 1 })).toBe('gap');
    expect(classifySiteIncident({ reachable: true, httpStatus: 404, degradedPages: 0 })).toBe('gap');
  });

  test('SO-l a reachable, 200, undegraded site classifies as ok', () => {
    expect(classifySiteIncident({ reachable: true, httpStatus: 200, degradedPages: 0 })).toBe('ok');
  });
});
