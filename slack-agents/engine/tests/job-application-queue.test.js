// job-application-queue.test.js — US-FW-113 (registry US-193):
// The job-application engine's queue discipline: the daily
// sweep around the registry's job-submission and
// append-only-ledger stories.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/jobApplicationQueue.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// counts only verified submissions, records each once in an
// append-only ledger, surfaces owner-only questions verbatim,
// and reports the day with its composition; Spokbot's sweep
// layer does not exist yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - recordSubmission(ledger, entry) -> { added: true } and
//      appends; a duplicate confirmationId returns
//      { added: false, reason: 'duplicate' } and leaves the
//      ledger byte-identical; the module exposes no update or
//      remove function (append-only)
//  - surfaceBlockedQuestion(application) -> { blocked: true,
//      question } with the exact question text, or
//      { blocked: false }; no result ever carries an answer
//  - dailyAccounting({ submitted, target, queued, blocked })
//      -> { submitted, target, queued, blocked,
//      blockedQuestions } counts with composition
//  - nextQueueBatch(queue, n) -> the next n workable items in
//      order, skipping blocked ones, which stay in the queue
'use strict';

const queueModule = require('../../utils/jobApplicationQueue');
const {
  recordSubmission,
  surfaceBlockedQuestion,
  dailyAccounting,
  nextQueueBatch,
} = queueModule;

describe('jobApplicationQueue — the daily sweep discipline (US-193)', () => {
  test('JQ-a a new verified submission is appended to the ledger', () => {
    const ledger = [
      { confirmationId: 'conf-001', role: 'Web Developer' },
    ];
    const entry = { confirmationId: 'conf-002', role: 'Web Marketer' };
    const res = recordSubmission(ledger, entry);
    expect(res).toEqual({ added: true });
    expect(ledger).toHaveLength(2);
    expect(ledger[1]).toEqual(entry);
  });

  test('JQ-b a duplicate confirmation identity is rejected and the ledger is byte-identical', () => {
    const ledger = [
      { confirmationId: 'conf-001', role: 'Web Developer' },
      { confirmationId: 'conf-002', role: 'Web Marketer' },
    ];
    const before = JSON.stringify(ledger);
    const res = recordSubmission(ledger, {
      confirmationId: 'conf-001', role: 'Web Developer',
    });
    expect(res).toEqual({ added: false, reason: 'duplicate' });
    expect(JSON.stringify(ledger)).toBe(before);
    expect(ledger).toHaveLength(2);
  });

  test('JQ-c the module is append-only: it exposes no update or remove function', () => {
    expect(queueModule.updateSubmission).toBeUndefined();
    expect(queueModule.updateEntry).toBeUndefined();
    expect(queueModule.removeSubmission).toBeUndefined();
    expect(queueModule.removeEntry).toBeUndefined();
    expect(queueModule.deleteSubmission).toBeUndefined();
    expect(queueModule.editSubmission).toBeUndefined();
  });

  test('JQ-d a blocked question is surfaced verbatim and no answer is ever returned', () => {
    const question = 'What is your expected salary for this role?';
    const res = surfaceBlockedQuestion({
      id: 'app-1', blocked: true, question,
    });
    expect(res).toEqual({ blocked: true, question });
    expect(res).not.toHaveProperty('answer');
    expect(JSON.stringify(res)).not.toMatch(/answer/i);
    const open = surfaceBlockedQuestion({ id: 'app-2', blocked: false });
    expect(open).toEqual({ blocked: false });
    expect(open).not.toHaveProperty('answer');
  });

  test('JQ-e the daily accounting returns the counts with their composition', () => {
    const acct = dailyAccounting({
      submitted: [
        { confirmationId: 'conf-001' },
        { confirmationId: 'conf-002' },
        { confirmationId: 'conf-003' },
      ],
      target: 50,
      queued: [{ id: 'app-9' }, { id: 'app-10' }],
      blocked: [
        { id: 'app-4', question: 'Are you authorized to work in this country?' },
        { id: 'app-5', question: 'What is your expected salary for this role?' },
      ],
    });
    expect(acct.submitted).toBe(3);
    expect(acct.target).toBe(50);
    expect(acct.queued).toBe(2);
    expect(acct.blocked).toBe(2);
    expect(acct.blockedQuestions).toEqual([
      { id: 'app-4', question: 'Are you authorized to work in this country?' },
      { id: 'app-5', question: 'What is your expected salary for this role?' },
    ]);
  });

  test('JQ-f the next batch skips blocked items, which remain in the queue', () => {
    const queue = [
      { id: 'app-1' },
      { id: 'app-2', blocked: true, question: 'Owner-only question?' },
      { id: 'app-3' },
      { id: 'app-4' },
    ];
    const batch = nextQueueBatch(queue, 2);
    expect(batch.map((a) => a.id)).toEqual(['app-1', 'app-3']);
    expect(queue).toHaveLength(4);
    expect(queue.map((a) => a.id)).toEqual(['app-1', 'app-2', 'app-3', 'app-4']);
  });
});
