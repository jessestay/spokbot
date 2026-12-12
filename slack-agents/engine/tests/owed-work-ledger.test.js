// owed-work-ledger.test.js — US-FW-119 (registry US-199):
// The owed-work ledger and its sweep: no promise without a
// mechanism.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/owedWorkLedger.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order, and a
// Dec 11, 2026 failure in the Muse operation itself:
// approved letter fixes were announced as "being applied" at
// 22:17 with no dispatch behind them, and sat unstarted until
// the owner asked at 23:27. The ledger rule the operation
// adopted — a record at the moment of commitment, dispatch
// before announcement, finished-but-unpresented as relay
// debt — is the contract pinned here.
//
// The contract pinned here (all pure / fake data; no network):
//  - the ledger is a plain array of rows starting from []; a
//      mechanism is { kind, id } with kind one of 'agent_run',
//      'schedule', 'tracked_item' and a non-empty id
//  - openCommitment(ledger, { commitment, mechanism }) ->
//      { ok: true, row } only when a live mechanism is named;
//      otherwise { ok: false, reason: 'no_mechanism' } and no
//      row is created
//  - recordWorkFinished(ledger, id) -> marks workFinished but
//      the row stays status 'open' (relay debt, not closure)
//  - recordDelivery(ledger, id, evidence) -> closes the row
//      only with non-empty delivery evidence; without it,
//      { ok: false, reason: 'no_evidence' } and the row stays
//      open
//  - sweepLedger(ledger, liveMechanisms, now) -> defects
//      [{ rowId, defect }] naming 'promised_without_mechanism',
//      'finished_not_delivered', and 'open_after_completion'
//      rows; a clean ledger returns []
'use strict';

const {
  openCommitment,
  recordWorkFinished,
  recordDelivery,
  sweepLedger,
} = require('../../utils/owedWorkLedger');

const NOW = '2026-12-11T23:40:00';

function openRow(ledger, commitment, mechanism) {
  const res = openCommitment(ledger, { commitment, mechanism });
  expect(res.ok).toBe(true);
  return res.row;
}

describe('owedWorkLedger — no promise without a mechanism (US-199)', () => {
  test('OWL-a a commitment with a live mechanism opens a row carrying both', () => {
    const ledger = [];
    const row = openRow(ledger, 'Send the corrected letters', {
      kind: 'agent_run',
      id: 'run-123',
    });
    expect(ledger).toHaveLength(1);
    expect(row.commitment).toBe('Send the corrected letters');
    expect(row.mechanism).toEqual({ kind: 'agent_run', id: 'run-123' });
    expect(row.status).toBe('open');
    expect(row.workFinished).toBe(false);
    expect(row.delivered).toBe(false);
    expect(typeof row.id).toBe('string');
    expect(row.id.length).toBeGreaterThan(0);
  });

  test('OWL-b a commitment with no mechanism is rejected as no_mechanism and creates no row', () => {
    const ledger = [];
    const res = openCommitment(ledger, {
      commitment: 'Apply the approved fixes',
      mechanism: null,
    });
    expect(res).toEqual({ ok: false, reason: 'no_mechanism' });
    expect(ledger).toEqual([]);
  });

  test('OWL-c a mechanism with no live identifier is rejected as no_mechanism', () => {
    const ledger = [];
    const noId = openCommitment(ledger, {
      commitment: 'Apply the approved fixes',
      mechanism: { kind: 'agent_run' },
    });
    expect(noId).toEqual({ ok: false, reason: 'no_mechanism' });
    const emptyId = openCommitment(ledger, {
      commitment: 'Apply the approved fixes',
      mechanism: { kind: 'schedule', id: '' },
    });
    expect(emptyId).toEqual({ ok: false, reason: 'no_mechanism' });
    expect(ledger).toEqual([]);
  });

  test('OWL-d finished work leaves the row open — finished is not delivered', () => {
    const ledger = [];
    const row = openRow(ledger, 'Draft the packet', {
      kind: 'tracked_item',
      id: 'item-9',
    });
    const res = recordWorkFinished(ledger, row.id);
    expect(res.ok).toBe(true);
    expect(res.row.workFinished).toBe(true);
    expect(res.row.status).toBe('open');
    expect(res.row.delivered).toBe(false);
  });

  test('OWL-e delivery with evidence closes the row and stores the evidence', () => {
    const ledger = [];
    const row = openRow(ledger, 'Draft the packet', {
      kind: 'tracked_item',
      id: 'item-9',
    });
    recordWorkFinished(ledger, row.id);
    const res = recordDelivery(ledger, row.id, 'Presented to the owner in chat, 2026-12-11');
    expect(res.ok).toBe(true);
    expect(res.row.status).toBe('closed');
    expect(res.row.delivered).toBe(true);
    expect(res.row.evidence).toMatch(/Presented to the owner/);
  });

  test('OWL-f delivery without evidence is refused and the row stays open', () => {
    const ledger = [];
    const row = openRow(ledger, 'Draft the packet', {
      kind: 'tracked_item',
      id: 'item-9',
    });
    recordWorkFinished(ledger, row.id);
    const res = recordDelivery(ledger, row.id, '');
    expect(res).toEqual({ ok: false, reason: 'no_evidence' });
    const after = recordWorkFinished(ledger, row.id);
    expect(after.row.status).toBe('open');
  });

  test('OWL-g unknown row ids are reported, not invented', () => {
    const ledger = [];
    expect(recordWorkFinished(ledger, 'no-such-row'))
      .toEqual({ ok: false, reason: 'not_found' });
    expect(recordDelivery(ledger, 'no-such-row', 'evidence'))
      .toEqual({ ok: false, reason: 'not_found' });
  });

  test('OWL-h the sweep names all three defect kinds against their rows', () => {
    const ledger = [];
    const orphan = openRow(ledger, 'Promised with a vanished run', {
      kind: 'agent_run',
      id: 'run-gone',
    });
    const undelivered = openRow(ledger, 'Finished but never presented', {
      kind: 'agent_run',
      id: 'run-live-1',
    });
    recordWorkFinished(ledger, undelivered.id);
    const afterCompletion = openRow(ledger, 'Run completed, row never closed', {
      kind: 'schedule',
      id: 'sched-7',
    });
    const defects = sweepLedger(ledger, [
      { id: 'run-live-1', state: 'live' },
      { id: 'sched-7', state: 'completed' },
    ], NOW);
    expect(defects).toContainEqual({
      rowId: orphan.id,
      defect: 'promised_without_mechanism',
    });
    expect(defects).toContainEqual({
      rowId: undelivered.id,
      defect: 'finished_not_delivered',
    });
    expect(defects).toContainEqual({
      rowId: afterCompletion.id,
      defect: 'open_after_completion',
    });
  });

  test('OWL-i a clean ledger sweeps to an empty defect list', () => {
    const ledger = [];
    openRow(ledger, 'Work in flight, mechanism live', {
      kind: 'agent_run',
      id: 'run-live-1',
    });
    const done = openRow(ledger, 'Finished and presented', {
      kind: 'tracked_item',
      id: 'item-9',
    });
    recordWorkFinished(ledger, done.id);
    recordDelivery(ledger, done.id, 'Presented to the owner in chat, 2026-12-11');
    const defects = sweepLedger(ledger, [
      { id: 'run-live-1', state: 'live' },
      { id: 'item-9', state: 'live' },
    ], NOW);
    expect(defects).toEqual([]);
  });
});
