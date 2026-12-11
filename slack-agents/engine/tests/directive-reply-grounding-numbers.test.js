// directive-reply-grounding-numbers.test.js — Gate 1 Fix 6:
// reply grounding extended to numbers/sourcing.
//
// Phase 4 (US-FW-041) grounded ACTION claims against receipts, but a
// reply could still invent a figure ("found 42 tasks") or cite a
// source it never consulted ("according to the dashboard…") and pass.
// Contract:
//  NG-a a sourcing claim (according to / per / X reports / source:)
//       with NO source-consulting receipt (webFetch/webSearch/urlCheck)
//       is a 'sourcing' violation.
//  NG-b the same claim WITH an ok webFetch receipt passes.
//  NG-c a numeric RESULT claim (found/total/there are/returned … N,
//       or N <countable noun>) whose value appears nowhere in the ok
//       receipts' evidence (argsSummary + artifacts) is a 'numbers'
//       violation.
//  NG-d a numeric result claim whose value IS in receipt evidence passes.
//  NG-e formatting equivalence: "$1,234" in the reply matches 1234 in
//       evidence; "50%" matches 50.
//  NG-f evidence from a FAILED receipt does not back a claim; bare
//       numbers that are not result claims (versions, phase numbers)
//       are not flagged.
// 'use strict';
const grounding = require('../../utils/replyGrounding');
const { checkReplyGrounding } = grounding;
const R = (tool, extra = {}) => ({ receiptId: 'rcpt_x', ts: new Date().toISOString(), agentId: 'cto', tool, status: 'ok', artifacts: [], argsSummary: {}, ...extra });

describe('Fix 6 — sourcing claims', () => {
  test('NG-a sourcing claim with no source receipt is a violation', () => {
    const { ok, violations } = checkReplyGrounding('According to the Vikunja board, the task is done.', [R('fileWrite')]);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('sourcing');
  });
  test('NG-b sourcing claim with an ok webFetch receipt passes', () => {
    const { ok, violations } = checkReplyGrounding('According to the page, the soak is still ahead.', [R('webFetch', { argsSummary: { url: 'https://spokbot.org' } })]);
    expect(ok).toBe(true);
    expect(violations).toEqual([]);
  });
  test('NG-a2 a failed webFetch does not back a sourcing claim', () => {
    const { ok, violations } = checkReplyGrounding('Per the status page, all is green.', [{ ...R('webFetch'), status: 'error' }]);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('sourcing');
  });
});

describe('Fix 6 — numeric result claims', () => {
  test('NG-c invented count with no matching receipt evidence is a violation', () => {
    const { ok, violations } = checkReplyGrounding('I found 42 open tasks in the project.', [R('vikunjaGetTask', { argsSummary: { taskId: 1282 } })]);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('numbers');
    expect(violations.find(v => v.family === 'numbers').excerpt).toContain('42');
  });
  test('NG-d count present in receipt evidence passes', () => {
    const { ok } = checkReplyGrounding('I found 42 open tasks in the project.', [R('fileRead', { argsSummary: { count: 42 } })]);
    expect(ok).toBe(true);
  });
  test('NG-e currency formatting equivalence ($1,234 vs 1234)', () => {
    const { ok } = checkReplyGrounding('The total is $1,234 for the run.', [R('fileRead', { artifacts: [{ kind: 'file', ref: 'x', bytes: 1234 }] })]);
    expect(ok).toBe(true);
  });
  test('NG-e2 percent formatting equivalence (50% vs 50)', () => {
    const { ok } = checkReplyGrounding('Coverage returned 50% passing.', [R('urlCheck', { argsSummary: { pct: 50 } })]);
    expect(ok).toBe(true);
  });
  test('NG-f failed-receipt evidence does not back a numeric claim', () => {
    const { ok, violations } = checkReplyGrounding('I found 42 open tasks.', [{ ...R('fileRead', { argsSummary: { count: 42 } }), status: 'error' }]);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('numbers');
  });
  test('NG-f2 bare non-result numbers are not flagged', () => {
    const { ok } = checkReplyGrounding('Phase 4 is next; see version 2 for the plan.', []);
    expect(ok).toBe(true);
  });
});
