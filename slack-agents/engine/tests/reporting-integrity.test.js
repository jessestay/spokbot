// reporting-integrity.test.js — US-FW-121 (registry US-201):
// Reporting integrity: counts with composition, claims
// verified live or labeled.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/reportingIntegrity.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse
// operation reports counts with their composition (a real
// count and a raw count for the same list once differed by
// orders of magnitude) and labels any claim not checked
// against its live source in the current run as unverified.
// Spokbot has no such guard.
//
// The contract pinned here (all pure / fake data; no network):
//  - countWithComposition(rows, isTestRow) ->
//      { counted, excluded, total }, always an object, never
//      a bare number; total is every row that existed,
//      excluded is the rows isTestRow flagged, counted is
//      total - excluded
//  - verifyClaims(claims, liveSources) -> one
//      { text, sourceId, sourceKind, status } per claim;
//      'verified' only when sourceKind is 'live' AND the
//      sourceId was actually read in this run (liveSources
//      is the list of source ids read — an input, not an
//      assumption); otherwise 'unverified'
//  - buildReport({ counts, claims }) -> { counts, claims }
//      preserving composition and labels; a claim whose
//      sourceKind is 'prior_report' or 'run_record' is
//      'unverified' in the built report by construction,
//      even if it arrived labeled 'verified'
'use strict';

const {
  countWithComposition,
  verifyClaims,
  buildReport,
} = require('../../utils/reportingIntegrity');

const isTestRow = row => row.internal === true;

describe('reportingIntegrity — counts with composition, claims labeled (US-201)', () => {
  test('RI-a a count returns its composition object, never a bare number', () => {
    const rows = [
      { id: 1 }, { id: 2 }, { id: 3 },
      { id: 4, internal: true }, { id: 5, internal: true },
    ];
    const res = countWithComposition(rows, isTestRow);
    expect(typeof res).toBe('object');
    expect(res).toEqual({ counted: 3, excluded: 2, total: 5 });
  });

  test('RI-b a count with nothing to exclude counts every row', () => {
    const res = countWithComposition([{ id: 1 }, { id: 2 }], isTestRow);
    expect(res).toEqual({ counted: 2, excluded: 0, total: 2 });
  });

  test('RI-c a claim whose live source was read in this run is verified', () => {
    const out = verifyClaims(
      [{ text: 'The list holds 360 subscribers', sourceId: 'crm-list', sourceKind: 'live' }],
      ['crm-list', 'billing-page'],
    );
    expect(out).toEqual([
      {
        text: 'The list holds 360 subscribers',
        sourceId: 'crm-list',
        sourceKind: 'live',
        status: 'verified',
      },
    ]);
  });

  test('RI-d a claim whose live source was not read in this run is labeled unverified', () => {
    const out = verifyClaims(
      [{ text: 'The list holds 360 subscribers', sourceId: 'crm-list', sourceKind: 'live' }],
      ['billing-page'],
    );
    expect(out).toHaveLength(1);
    expect(out[0].status).toBe('unverified');
    expect(out[0].text).toMatch(/360 subscribers/);
  });

  test('RI-e a built report carries the composition and every claim label', () => {
    const counts = countWithComposition(
      [{ id: 1 }, { id: 2, internal: true }],
      isTestRow,
    );
    const claims = verifyClaims(
      [
        { text: 'Checked claim', sourceId: 'crm-list', sourceKind: 'live' },
        { text: 'Unchecked claim', sourceId: 'status-page', sourceKind: 'live' },
      ],
      ['crm-list'],
    );
    const report = buildReport({ counts, claims });
    expect(report.counts).toEqual({ counted: 1, excluded: 1, total: 2 });
    expect(report.claims.map(c => c.status)).toEqual(['verified', 'unverified']);
  });

  test('RI-f a claim sourced from a prior report is unverified by construction', () => {
    const report = buildReport({
      counts: { counted: 1, excluded: 0, total: 1 },
      claims: [
        {
          text: 'The list held 360 subscribers',
          sourceId: 'digest-2026-12-10',
          sourceKind: 'prior_report',
          status: 'verified',
        },
      ],
    });
    expect(report.claims[0].status).toBe('unverified');
  });

  test('RI-g a claim sourced from a run record is unverified by construction', () => {
    const report = buildReport({
      counts: { counted: 1, excluded: 0, total: 1 },
      claims: [
        {
          text: 'The suite passed',
          sourceId: 'run-log-42',
          sourceKind: 'run_record',
          status: 'verified',
        },
      ],
    });
    expect(report.claims[0].status).toBe('unverified');
  });
});
