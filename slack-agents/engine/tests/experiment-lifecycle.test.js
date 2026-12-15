// experiment-lifecycle.test.js — US-FW-112 (registry US-192):
// Growth experiment lifecycle: test cells with pass and kill
// bars and grade dates.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/experimentRegister.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// runs growth as graded test cells — hypothesis, sample, pass
// bar, kill bar, grade date within 14 days, escalation after a
// repeated same-stage fail; Spokbot has no register yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - createTestCell(spec) -> { valid: false, missing: [...] }
//      naming every missing element, or { valid: true, cell }
//      for a complete spec; a gradeDate more than 14 days after
//      createdAt is reported as a missing 'gradeDate'; the cell
//      carries the spec fields plus history: [] and graded: false
//  - gradeCell(cell, { metric, stage }) -> 'pass' at or above
//      passBar, 'fail' at or below killBar, 'continue' between,
//      'escalate' when the metric would fail and cell.history
//      already shows a prior fail at the same stage
//  - dueForGrading(cells, today) -> cells whose gradeDate is on
//      or before today and that are not yet graded
'use strict';

const {
  createTestCell,
  gradeCell,
  dueForGrading,
} = require('../../utils/experimentRegister');

const COMPLETE = {
  hypothesis: 'A free sample converts better than a paid first step',
  sample: { audience: 'owner-list', size: 25, free: true },
  passBar: 5,
  killBar: 1,
  createdAt: '2026-12-11',
  gradeDate: '2026-12-20',
};

describe('experimentRegister — test cells with pass/kill bars and grade dates (US-192)', () => {
  test('EL-a an incomplete spec is refused with every missing element named', () => {
    const res = createTestCell({ hypothesis: 'Something might work' });
    expect(res.valid).toBe(false);
    expect(res.missing).toEqual(
      expect.arrayContaining(['sample', 'passBar', 'killBar', 'gradeDate']),
    );
    expect(res.cell).toBeUndefined();
    const empty = createTestCell({});
    expect(empty.valid).toBe(false);
    expect(empty.missing).toEqual(
      expect.arrayContaining(['hypothesis', 'sample', 'passBar', 'killBar', 'gradeDate']),
    );
  });

  test('EL-b a complete spec with a grade date within 14 days becomes a cell', () => {
    const res = createTestCell(COMPLETE);
    expect(res.valid).toBe(true);
    expect(res.cell.hypothesis).toBe(COMPLETE.hypothesis);
    expect(res.cell.passBar).toBe(5);
    expect(res.cell.killBar).toBe(1);
    expect(res.cell.gradeDate).toBe('2026-12-20');
    expect(res.cell.history).toEqual([]);
    expect(res.cell.graded).toBe(false);
  });

  test('EL-c a grade date more than 14 days after creation is not a cell', () => {
    const res = createTestCell({ ...COMPLETE, gradeDate: '2027-02-01' });
    expect(res.valid).toBe(false);
    expect(res.missing).toContain('gradeDate');
  });

  test('EL-d results grade to pass, fail, or continue against the bars', () => {
    const { cell } = createTestCell(COMPLETE);
    expect(gradeCell(cell, { metric: 5, stage: 'claim' })).toBe('pass');
    expect(gradeCell(cell, { metric: 9, stage: 'claim' })).toBe('pass');
    expect(gradeCell(cell, { metric: 1, stage: 'claim' })).toBe('fail');
    expect(gradeCell(cell, { metric: 0, stage: 'claim' })).toBe('fail');
    expect(gradeCell(cell, { metric: 3, stage: 'claim' })).toBe('continue');
  });

  test('EL-e a second fail at the same funnel stage escalates', () => {
    const { cell } = createTestCell(COMPLETE);
    const withHistory = {
      ...cell,
      history: [{ stage: 'claim', outcome: 'fail', metric: 0 }],
    };
    expect(gradeCell(withHistory, { metric: 0, stage: 'claim' })).toBe('escalate');
    expect(gradeCell(withHistory, { metric: 0, stage: 'click' })).toBe('fail');
    expect(gradeCell(withHistory, { metric: 9, stage: 'claim' })).toBe('pass');
  });

  test('EL-f dueForGrading returns only ungraded cells whose grade date has arrived', () => {
    const cells = [
      { id: 'c1', gradeDate: '2026-12-10', graded: false },
      { id: 'c2', gradeDate: '2026-12-11', graded: false },
      { id: 'c3', gradeDate: '2026-12-25', graded: false },
      { id: 'c4', gradeDate: '2026-12-01', graded: true },
    ];
    const due = dueForGrading(cells, '2026-12-11');
    expect(due.map((c) => c.id)).toEqual(['c1', 'c2']);
  });
});
