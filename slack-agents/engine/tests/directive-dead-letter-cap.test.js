// directive-dead-letter-cap.test.js — Phase 1 slice 2: the lifetime
// dead-letter cap + visible failure notice (engine/directiveFinalize.js).
//
// The soak's failure mode (spokbot-soak-report-2026-11-20.md +
// diagnosis sec.1): v2 was retried and auto-requeued 16+ times over
// 28 hours — 3 failures per cycle, then up to 8 resurrections with a
// fresh budget each (up to 27 executions) — silently. Nobody in the
// channel where the directive was issued ever saw it die.
//
// The design composes WITH the US-117 contract instead of replacing
// it (the per-cycle behavior is pinned by us-117-dead-letter.test.js
// and durable-a3-receipt-note.test.js and does not change): a cycle
// is the initial attempt + 3 queued retries (4 executions), then a
// dead-letter with a requeueAt, and the drain resurrects after
// cooldown. What the cap adds is a LIFETIME bound: the attempt
// counter rides through the retry queue and every resurrection, and
// at MAX_DIRECTIVE_ATTEMPTS (6) failed executions the death is
// FINAL — no requeueAt, never resurrected — and finalizeDelegation
// posts a plain-language failure notice into the originating
// channel, threaded on the directive itself. Six = one full US-117
// cycle (4 executions) plus two further failed executions in the
// resurrected second life: a transient-cause death is cured by the
// resurrection itself (a new window, >=30 min later), so two more
// failures after it prove the cause structural. A non-final death
// gets NO notice — it may yet complete, and the notice is the "a
// human must look" signal. The park ticket + engine-gap alarm still
// fire on every death.
//
// Legacy entries (created before the cap, no `final` flag) keep the
// old drain semantics.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-dlcap-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

// updateAgentHealth writes .state/.agent-health.json (instancePaths state dir).
// Snapshot and restore so the suite leaves the tree as it found it.
const HEALTH_PATH = path.join(__dirname, '..', '..', '.state', '.agent-health.json');
let priorHealth = null;
beforeAll(() => { try { priorHealth = fs.readFileSync(HEALTH_PATH, 'utf8'); } catch {} });
afterAll(() => {
  try {
    if (priorHealth === null) fs.unlinkSync(HEALTH_PATH);
    else fs.writeFileSync(HEALTH_PATH, priorHealth);
  } catch {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
});

const finalize = require('../directiveFinalize');

const fakeAgent = { handleDelegation: jest.fn(async () => ({})), init: jest.fn() };
beforeAll(() => {
  finalize.init({ getAgent: () => fakeAgent, agentIds: ['cto'] });
});

const item = (over = {}) => ({
  channel: 'C0ASH4TF604',
  m: { ts: '1791752904.751359' },
  text: '[from: CEO → CTO] Write the staging verification memo',
  msgTs: 1791752904.751359,
  agentId: 'cto',
  ...over,
});
const noopHealth = () => {};

describe('the cap', () => {
  test('MAX_DIRECTIVE_ATTEMPTS is exported and equals 6', () => {
    expect(finalize.MAX_DIRECTIVE_ATTEMPTS).toBe(6);
  });

  test('attempts accumulate across cycles: 4th failure is a US-117 death (resurrectable), 6th is FINAL', () => {
    const state = {};
    // Cycle 1 = initial attempt + 3 queued retries. Failures 1-3 are
    // queued with the lifetime count riding along; each drain
    // restores the count onto the delegation item.
    let current = item();
    for (const expected of [1, 2, 3]) {
      expect(finalize.recordRetryFailure(state, current, 'no_result', noopHealth)).toBe(false);
      expect(state._pendingRetry).toHaveLength(1);
      expect(state._pendingRetry[0].attempts).toBe(expected);
      const batch = [];
      finalize.drainPendingRetry(state, null, batch);
      expect(batch).toHaveLength(1);
      expect(batch[0].attempts).toBe(expected);
      current = batch[0];
    }
    // Failure 4 (the per-cycle counter already reads 3) dead-letters,
    // but NOT final: the classic US-117 entry, requeueAt stamped for
    // auto-resurrection, lifetime count 4 recorded.
    expect(finalize.recordRetryFailure(state, current, 'no_result', noopHealth)).toBe(true);
    expect(state._deadLetter).toHaveLength(1);
    const first = state._deadLetter[0];
    expect(first.attempts).toBe(4);
    expect(first.final).toBeUndefined();
    expect(typeof first.requeueAt).toBe('string');
    // The drain resurrects it, carrying the lifetime count.
    const resurrected = [];
    expect(finalize.drainDeadLetterRequeues(state, null, resurrected, Date.now() + 31 * 60 * 1000)).toBe(1);
    expect(resurrected).toHaveLength(1);
    expect(resurrected[0].attempts).toBe(4);
    expect(resurrected[0].requeues).toBe(1);
    // Second life, failure 5 -> queued with attempts=5 (the per-cycle
    // counter restarted at the resurrection, the lifetime one did not).
    expect(finalize.recordRetryFailure(state, resurrected[0], 'no_result', noopHealth)).toBe(false);
    expect(state._pendingRetry[0].attempts).toBe(5);
    const batch5 = [];
    finalize.drainPendingRetry(state, null, batch5);
    // Failure 6 -> the lifetime cap: dead-lettered FINAL, no resurrection.
    expect(finalize.recordRetryFailure(state, batch5[0], 'no_result', noopHealth)).toBe(true);
    expect(state._deadLetter).toHaveLength(1);
    const e = state._deadLetter[0];
    expect(e.attempts).toBe(6);
    expect(e.final).toBe(true);
    expect(e.requeueAt).toBeUndefined();
    expect(e.reason).toBe('no_result');
  });

  test('a FINAL entry is never resurrected by the requeue drain, even long after any cooldown', () => {
    const state = { _deadLetter: [{
      channel: 'C0ASH4TF604', ts: '1791752904.751359', agentId: 'cto',
      text: '[from: CEO → CTO] Write the staging verification memo',
      fullText: '[from: CEO → CTO] Write the staging verification memo',
      msgTs: 1791752904.751359, attempts: 6, final: true,
      failedAt: new Date(Date.now() - 86400e3).toISOString(), reason: 'no_result',
    }] };
    const pending = [];
    expect(finalize.drainDeadLetterRequeues(state, null, pending, Date.now())).toBe(0);
    expect(pending).toHaveLength(0);
    expect(state._deadLetter).toHaveLength(1);
  });

  test('a legacy entry (no final flag) keeps the old drain semantics', () => {
    const state = { _deadLetter: [{
      channel: 'C0ASH4TF604', ts: '1791752904.751359', agentId: 'cto',
      text: '[from: CEO → CTO] legacy directive',
      fullText: '[from: CEO → CTO] legacy directive',
      msgTs: 1791752904.751359, requeues: 0,
      requeueAt: new Date(Date.now() - 60e3).toISOString(),
      failedAt: new Date(Date.now() - 3600e3).toISOString(), reason: 'no_result',
    }] };
    const pending = [];
    expect(finalize.drainDeadLetterRequeues(state, null, pending, Date.now())).toBe(1);
    expect(pending).toHaveLength(1);
    expect(pending[0].requeues).toBe(1);
    expect(state._deadLetter).toHaveLength(0);
  });
});

describe('postDeadLetterNotice', () => {
  test('posts one threaded, plain-language notice naming the directive and that it failed', async () => {
    const client = { chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000009' })) } };
    const posted = await finalize.postDeadLetterNotice(client, item(), 'no_result');
    expect(posted).toBe(true);
    expect(client.chat.postMessage).toHaveBeenCalledTimes(1);
    const arg = client.chat.postMessage.mock.calls[0][0];
    expect(arg.channel).toBe('C0ASH4TF604');
    expect(arg.thread_ts).toBe('1791752904.751359');
    expect(arg.text).toMatch(/Directive failed/);
    expect(arg.text).toMatch(/Write the staging verification memo/);
    expect(arg.text).toMatch(/attempted 6 times/);
    expect(arg.text).toMatch(/will not be retried automatically/);
    // Plain language: the internal reason code never reaches the channel.
    expect(arg.text).not.toMatch(/no_result/);
  });

  test('a failing Slack client is swallowed (returns false, never throws)', async () => {
    const client = { chat: { postMessage: jest.fn(async () => { throw new Error('slack down'); }) } };
    await expect(finalize.postDeadLetterNotice(client, item(), 'no_result')).resolves.toBe(false);
  });

  test('no usable client -> returns false without throwing', async () => {
    await expect(finalize.postDeadLetterNotice(null, item(), 'no_result')).resolves.toBe(false);
    await expect(finalize.postDeadLetterNotice({}, item(), 'no_result')).resolves.toBe(false);
  });
});

describe('finalizeDelegation integration', () => {
  test('a null result on the final (6th) attempt dead-letters FINAL and posts the notice in-channel', async () => {
    const client = { chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000010' })) } };
    const state = {};
    const processed = await finalize.finalizeDelegation(client, state, item({ attempts: 5 }), null);
    expect(processed).toBe(0);
    expect(state._deadLetter).toHaveLength(1);
    expect(state._deadLetter[0].final).toBe(true);
    expect(state._deadLetter[0].requeueAt).toBeUndefined();
    expect(client.chat.postMessage).toHaveBeenCalledTimes(1);
    const arg = client.chat.postMessage.mock.calls[0][0];
    expect(arg.channel).toBe('C0ASH4TF604');
    expect(arg.thread_ts).toBe('1791752904.751359');
    expect(arg.text).toMatch(/Directive failed/);
  });

  test('a null result that dead-letters NON-final (first US-117 death) posts NO notice', async () => {
    const client = { chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000012' })) } };
    const state = { _retries: { 'C0ASH4TF604:1791752904.751359': 3 } };
    await finalize.finalizeDelegation(client, state, item({ attempts: 2 }), null);
    expect(state._deadLetter).toHaveLength(1);
    expect(state._deadLetter[0].final).toBeUndefined();
    expect(typeof state._deadLetter[0].requeueAt).toBe('string');
    expect(client.chat.postMessage).not.toHaveBeenCalled();
  });

  test('a null result before any dead-letter queues a retry and posts NO notice', async () => {
    const client = { chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000011' })) } };
    const state = {};
    const processed = await finalize.finalizeDelegation(client, state, item(), null);
    expect(processed).toBe(0);
    expect(state._deadLetter).toBeUndefined();
    expect(state._pendingRetry).toHaveLength(1);
    expect(state._pendingRetry[0].attempts).toBe(1);
    expect(client.chat.postMessage).not.toHaveBeenCalled();
  });
});
