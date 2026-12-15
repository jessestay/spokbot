// directive-claims.test.js — Phase 4 (US-FW-040): directive claims.
//
// Phase 3 slice 1's battery A re-run executed one directive TWICE
// in a single poller cycle: the retry drain pushed it from
// _pendingRetry and the channel scan pushed it again from the live
// channel, because the earlier cycle that had picked it up was
// killed before its state commit — nothing on disk said the
// directive was spoken for.
//
// The contract pinned here (engine/directiveClaims.js + its wiring
// in the shared drains in engine/directiveFinalize.js):
//  - tryClaim is first-come-first-served per channel:ts — two
//    claimers, exactly one winner; the loser is told 'held'.
//  - A completed mark is terminal: later claims return 'completed'
//    and never re-execute a finished directive, even when the
//    state commit that carried the completion was interrupted.
//  - A claim older than the TTL (default: the directive execution
//    envelope budget) is reclaimable — the killed-claimer path.
//  - The expiry sweep hands an expired, never-completed claim to
//    the retry queue (injected requeue callback) carrying its
//    original text/agent/counters, then clears the claim — a
//    crashed directive is delayed by at most one envelope budget,
//    never lost, even below the channel watermark.
//  - releaseClaim frees a live claim for immediate re-claim (the
//    normal failure path: the retry machinery owns the future);
//    it never deletes a completed mark.
//  - The retry drain claims what it pushes: after a drain, the
//    same key is 'held' for any second claimer; an entry whose
//    key already carries a live claim is not pushed at all.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-claims-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
delete process.env.VIKUNJA_TOKEN;

function impl(rel, name) {
  try { return require(rel); }
  catch (e) { throw new Error(`missing implementation ${name}: ${e.message}`); }
}

const claims = impl('../directiveClaims', 'engine/directiveClaims.js');
const { tryClaim, completeClaim, releaseClaim, sweepExpiredClaims, claimKey, DEFAULT_CLAIM_TTL_MS } = claims;

const CH = 'C0CKARA4JSH';
const TS = '1795276147.366579';
const ITEM = { agentId: 'cto', msgTs: TS, text: '[from: CEO → CTO] battery directive', requeues: 0, attempts: 1 };

afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

describe('directiveClaims — claim semantics', () => {
  test('two claimers, one winner: the second is held', () => {
    const state = {};
    const first = tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM });
    const second = tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: 2000, item: ITEM });
    expect(first).toBe('claimed');
    expect(second).toBe('held');
    expect(state._claims[claimKey(CH, TS)].claimer).toBe('drain');
    expect(state._claims[claimKey(CH, TS)].claimedAt).toBe(1000);
  });

  test('a completed mark is terminal — later claims are refused as completed', () => {
    const state = {};
    expect(tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM })).toBe('claimed');
    expect(completeClaim(state, { channel: CH, ts: TS, now: 5000 })).toBe(true);
    // Even long past the TTL, a completed directive never re-claims.
    const late = tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: 1000 + DEFAULT_CLAIM_TTL_MS + 999999, item: ITEM });
    expect(late).toBe('completed');
    expect(state._claims[claimKey(CH, TS)].status).toBe('completed');
  });

  test('a claim older than the envelope budget is reclaimable (killed claimer)', () => {
    const state = {};
    expect(tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM })).toBe('claimed');
    const after = tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: 1000 + DEFAULT_CLAIM_TTL_MS + 1, item: ITEM });
    expect(after).toBe('reclaimed');
    expect(state._claims[claimKey(CH, TS)].claimer).toBe('poller-scan');
  });

  test('a claim inside the envelope budget is NOT reclaimable', () => {
    const state = {};
    tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM });
    const inside = tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: 1000 + DEFAULT_CLAIM_TTL_MS - 1, item: ITEM });
    expect(inside).toBe('held');
  });

  test('releaseClaim frees a live claim for an immediate re-claim, and never deletes a completed mark', () => {
    const state = {};
    tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM });
    expect(releaseClaim(state, { channel: CH, ts: TS })).toBe(true);
    expect(state._claims[claimKey(CH, TS)]).toBeUndefined();
    expect(tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: 1500, item: ITEM })).toBe('claimed');

    completeClaim(state, { channel: CH, ts: TS, now: 2000 });
    expect(releaseClaim(state, { channel: CH, ts: TS })).toBe(false);
    expect(state._claims[claimKey(CH, TS)].status).toBe('completed');
  });

  test('expiry sweep requeues a crashed directive with its original payload and clears the claim', () => {
    const state = {};
    tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM });
    const requeued = [];
    const swept = sweepExpiredClaims(state, {
      now: 1000 + DEFAULT_CLAIM_TTL_MS + 1,
      requeue: (entry) => requeued.push(entry),
    });
    expect(swept).toEqual([claimKey(CH, TS)]);
    expect(requeued).toHaveLength(1);
    expect(requeued[0].channel).toBe(CH);
    expect(requeued[0].m.ts).toBe(TS);
    expect(requeued[0].agentId).toBe('cto');
    expect(requeued[0].text).toBe(ITEM.text);
    expect(requeued[0].attempts).toBe(1);
    expect(state._claims[claimKey(CH, TS)]).toBeUndefined();
  });

  test('expiry sweep leaves live claims and completed marks alone', () => {
    const state = {};
    tryClaim(state, { channel: CH, ts: TS, claimer: 'drain', now: 1000, item: ITEM });
    tryClaim(state, { channel: CH, ts: '1795276200.000100', claimer: 'drain', now: 1000, item: ITEM });
    completeClaim(state, { channel: CH, ts: '1795276200.000100', now: 2000 });
    const requeued = [];
    const swept = sweepExpiredClaims(state, { now: 1000 + 60000, requeue: (e) => requeued.push(e) });
    expect(swept).toEqual([]);
    expect(requeued).toHaveLength(0);
    expect(state._claims[claimKey(CH, TS)].status).toBe('claimed');
    expect(state._claims[claimKey(CH, '1795276200.000100')].status).toBe('completed');
  });
});

describe('directiveClaims — drain wiring (the battery A defect)', () => {
  const finalize = impl('../directiveFinalize', 'engine/directiveFinalize.js');

  function fakeAgent() { return { handleDelegation: async () => ({}), init: () => {} }; }

  test('the retry drain claims what it pushes — the same key is then held for the scan', () => {
    finalize.init({ getAgent: () => fakeAgent(), agentIds: ['cto'] });
    const state = {
      _pendingRetry: [{ channel: CH, ts: TS, msgTs: TS, agentId: 'cto', text: ITEM.text, requeues: 0, attempts: 1 }],
    };
    const pending = [];
    finalize.drainPendingRetry(state, null, pending);
    expect(pending).toHaveLength(1);
    // The scan arriving later in the same cycle must NOT push it again.
    const scanClaim = tryClaim(state, { channel: CH, ts: TS, claimer: 'poller-scan', now: Date.now(), item: ITEM });
    expect(scanClaim).toBe('held');
  });

  test('the retry drain does not push an entry whose key already carries a live claim', () => {
    finalize.init({ getAgent: () => fakeAgent(), agentIds: ['cto'] });
    const state = {
      _pendingRetry: [{ channel: CH, ts: TS, msgTs: TS, agentId: 'cto', text: ITEM.text, requeues: 0, attempts: 1 }],
    };
    tryClaim(state, { channel: CH, ts: TS, claimer: 'other-path', now: Date.now(), item: ITEM });
    const pending = [];
    finalize.drainPendingRetry(state, null, pending);
    expect(pending).toHaveLength(0);
  });
});
