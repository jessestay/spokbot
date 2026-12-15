// prediction-register.test.js — US-FW-120 (registry US-200):
// The prediction register: dated, falsifiable predictions,
// graded on their dates.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/predictionRegister.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse
// operation runs its tests as dated, falsifiable cells: a
// pass number, a kill number, and a grade date registered up
// front, with verdicts rendered on the date against the bar.
// Spokbot has no such register.
//
// The contract pinned here (all pure / fake data; no network):
//  - a register is a plain array of prediction records
//      starting from []; all dates are ISO date strings
//  - registerPrediction({ claim, passBar, gradeDate, owner })
//      -> { ok: true, prediction } carrying the four fields
//      verbatim plus verdict null and outcome null; a missing
//      gradeDate or passBar is { ok: false, missing: [...] }
//      naming each missing field
//  - duePredictions(register, today) -> ungraded predictions
//      whose grade date is on or before today
//  - gradePrediction(register, id, { verdict, outcome }) ->
//      records the verdict against the entry's own pass bar
//      WITH the deciding outcome; an already-graded entry is
//      { ok: false, reason: 'already_graded' }
//  - overdueUngraded(register, today) -> predictions strictly
//      past their grade date with no verdict
'use strict';

const {
  registerPrediction,
  duePredictions,
  gradePrediction,
  overdueUngraded,
} = require('../../utils/predictionRegister');

function add(register, entry) {
  const res = registerPrediction(entry);
  expect(res.ok).toBe(true);
  register.push(res.prediction);
  return res.prediction;
}

describe('predictionRegister — dated, falsifiable, graded (US-200)', () => {
  test('PR-a a complete prediction registers carrying its fields and no verdict', () => {
    const res = registerPrediction({
      claim: 'The free sample cell converts at least 26 of 346 recipients',
      passBar: '26 or more claims',
      gradeDate: '2026-12-15',
      owner: 'growth-lead',
    });
    expect(res.ok).toBe(true);
    expect(res.prediction.claim).toMatch(/free sample cell/);
    expect(res.prediction.passBar).toBe('26 or more claims');
    expect(res.prediction.gradeDate).toBe('2026-12-15');
    expect(res.prediction.owner).toBe('growth-lead');
    expect(res.prediction.verdict).toBeNull();
    expect(res.prediction.outcome).toBeNull();
    expect(typeof res.prediction.id).toBe('string');
    expect(res.prediction.id.length).toBeGreaterThan(0);
  });

  test('PR-b a prediction with no grade date or no pass bar is rejected, naming what is missing', () => {
    const noDate = registerPrediction({
      claim: 'It will work eventually',
      passBar: 'some claims',
      owner: 'growth-lead',
    });
    expect(noDate.ok).toBe(false);
    expect(noDate.missing).toContain('gradeDate');
    const noBar = registerPrediction({
      claim: 'It will work eventually',
      gradeDate: '2026-12-15',
      owner: 'growth-lead',
    });
    expect(noBar.ok).toBe(false);
    expect(noBar.missing).toContain('passBar');
    const neither = registerPrediction({
      claim: 'It will work eventually',
      owner: 'growth-lead',
    });
    expect(neither.ok).toBe(false);
    expect(neither.missing).toEqual(expect.arrayContaining(['gradeDate', 'passBar']));
    expect(neither.missing).toHaveLength(2);
  });

  test('PR-c due predictions are exactly the ungraded ones whose grade date has arrived', () => {
    const register = [];
    const past = add(register, {
      claim: 'Cell A converts', passBar: '10 claims',
      gradeDate: '2026-12-10', owner: 'growth-lead',
    });
    const today = add(register, {
      claim: 'Cell B converts', passBar: '10 claims',
      gradeDate: '2026-12-11', owner: 'growth-lead',
    });
    add(register, {
      claim: 'Cell C converts', passBar: '10 claims',
      gradeDate: '2026-12-20', owner: 'growth-lead',
    });
    const due = duePredictions(register, '2026-12-11');
    expect(due.map(p => p.id).sort()).toEqual([past.id, today.id].sort());
  });

  test('PR-d a graded prediction is no longer due', () => {
    const register = [];
    const p = add(register, {
      claim: 'Cell A converts', passBar: '10 claims',
      gradeDate: '2026-12-10', owner: 'growth-lead',
    });
    gradePrediction(register, p.id, { verdict: 'pass', outcome: '14 claims landed' });
    expect(duePredictions(register, '2026-12-11')).toEqual([]);
  });

  test('PR-e grading records the verdict and the outcome that decided it', () => {
    const register = [];
    const p = add(register, {
      claim: 'Cell A converts', passBar: '10 claims',
      gradeDate: '2026-12-10', owner: 'growth-lead',
    });
    const res = gradePrediction(register, p.id, {
      verdict: 'fail',
      outcome: 'Only 3 claims landed by the grade date',
    });
    expect(res.ok).toBe(true);
    expect(res.prediction.verdict).toBe('fail');
    expect(res.prediction.outcome).toMatch(/3 claims/);
  });

  test('PR-f grading an already-graded prediction is refused and the first verdict stands', () => {
    const register = [];
    const p = add(register, {
      claim: 'Cell A converts', passBar: '10 claims',
      gradeDate: '2026-12-10', owner: 'growth-lead',
    });
    gradePrediction(register, p.id, { verdict: 'pass', outcome: '14 claims landed' });
    const res = gradePrediction(register, p.id, {
      verdict: 'fail',
      outcome: 'Recount says 9',
    });
    expect(res).toEqual({ ok: false, reason: 'already_graded' });
    expect(register[0].verdict).toBe('pass');
    expect(register[0].outcome).toMatch(/14 claims/);
  });

  test('PR-g grading an unknown prediction is reported, not invented', () => {
    const register = [];
    const res = gradePrediction(register, 'no-such-prediction', {
      verdict: 'pass',
      outcome: 'n/a',
    });
    expect(res).toEqual({ ok: false, reason: 'not_found' });
  });

  test('PR-h overdue ungraded predictions are named; due-today is not yet overdue', () => {
    const register = [];
    const overdue = add(register, {
      claim: 'Cell A converts', passBar: '10 claims',
      gradeDate: '2026-12-10', owner: 'growth-lead',
    });
    add(register, {
      claim: 'Cell B converts', passBar: '10 claims',
      gradeDate: '2026-12-11', owner: 'growth-lead',
    });
    const gradedLate = add(register, {
      claim: 'Cell C converts', passBar: '10 claims',
      gradeDate: '2026-12-09', owner: 'growth-lead',
    });
    gradePrediction(register, gradedLate.id, {
      verdict: 'pass',
      outcome: '12 claims landed',
    });
    const named = overdueUngraded(register, '2026-12-11');
    expect(named.map(p => p.id)).toEqual([overdue.id]);
  });
});
