// engine/directiveClaims.js — Phase 4 (US-FW-040): directive claims.
//
// Phase 3 slice 1's battery A re-run executed one directive TWICE
// in a single poller cycle: the retry drain pushed it from
// _pendingRetry and the channel scan pushed it again from the live
// channel, because the earlier cycle that had picked it up was
// killed before its state commit — nothing on disk said the
// directive was spoken for. The two executions were idempotent by
// luck, not by design.
//
// A claim is the durable "spoken for" mark. It lives in the poll
// state (state._claims, keyed channel:ts) and is written BEFORE
// execution begins; the poller saves the state immediately after
// its drain+scan phase, so a claim survives the process that made
// it. Lifecycle:
//
//   tryClaim ──► 'claimed'    this claimer owns the directive now
//             ──► 'held'      a live claim (younger than the TTL)
//                             already owns it — do not execute
//             ──► 'completed' a terminal completion mark exists —
//                             never execute again
//             ──► 'reclaimed' the previous claim outlived the TTL
//                             (its claimer died); ownership moves
//   completeClaim  success: the claim becomes the terminal mark
//   releaseClaim   failure handed to the retry/dead-letter
//                  machinery (or a rescan): the claim is deleted
//                  so the owner's next pickup can claim at once
//   sweepExpiredClaims  cycle-start crash recovery: a claim that
//                  outlived the TTL without settling is handed
//                  back to the retry queue (injected callback)
//                  with its original payload and cleared — a
//                  crashed directive is delayed by at most one
//                  envelope budget, never lost, even when its
//                  message sits below the channel watermark.
//
// The TTL defaults to the directive execution envelope budget
// (5,400,000ms — the poller's DEFAULT_INLINE_TIMEOUT_MS): a claim
// younger than that may still be legitimately executing; an older
// one cannot be, because the envelope would have killed the run.
// MACF_DIRECTIVE_CLAIM_TTL_MS overrides.
'use strict';

const { ensureDelegationHeader } = require('../utils/delegationHeader');

const DEFAULT_CLAIM_TTL_MS = 5400000;

function claimTtlMs() {
  const v = Number(process.env.MACF_DIRECTIVE_CLAIM_TTL_MS);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_CLAIM_TTL_MS;
}

function claimKey(channel, ts) {
  return `${channel}:${ts}`;
}

function claimsOf(state) {
  if (!state._claims || typeof state._claims !== 'object') state._claims = {};
  return state._claims;
}

function tryClaim(state, { channel, ts, claimer = 'unknown', now = Date.now(), ttlMs = claimTtlMs(), item = null } = {}) {
  const claims = claimsOf(state);
  const key = claimKey(channel, ts);
  const existing = claims[key];
  if (existing && existing.status === 'completed') return 'completed';
  if (existing && existing.status === 'claimed' && now - (existing.claimedAt || 0) <= ttlMs) {
    return 'held';
  }
  const wasExpired = !!(existing && existing.status === 'claimed');
  claims[key] = {
    claimer,
    claimedAt: now,
    status: 'claimed',
    agentId: (item && item.agentId) || (existing && existing.agentId) || null,
    msgTs: (item && item.msgTs) || (existing && existing.msgTs) || ts,
    text: (item && item.text) || (existing && existing.text) || '',
    requeues: (item && item.requeues) || 0,
    attempts: (item && item.attempts) || 0,
  };
  return wasExpired ? 'reclaimed' : 'claimed';
}

function completeClaim(state, { channel, ts, now = Date.now() } = {}) {
  const claims = claimsOf(state);
  const key = claimKey(channel, ts);
  const existing = claims[key];
  if (!existing) return false;
  existing.status = 'completed';
  existing.completedAt = now;
  return true;
}

// Release a live claim so the retry machinery's next pickup (or a
// rescan) can claim immediately. A completed mark is terminal and
// is never released.
function releaseClaim(state, { channel, ts } = {}) {
  const claims = claimsOf(state);
  const key = claimKey(channel, ts);
  const existing = claims[key];
  if (!existing || existing.status !== 'claimed') return false;
  delete claims[key];
  return true;
}

function liveClaim(state, { channel, ts, now = Date.now(), ttlMs = claimTtlMs() } = {}) {
  const claims = claimsOf(state);
  const c = claims[claimKey(channel, ts)];
  if (!c || c.status !== 'claimed') return null;
  return now - (c.claimedAt || 0) <= ttlMs ? c : null;
}

// Crash recovery: every 'claimed' entry older than the TTL whose
// execution evidently never settled is handed to the injected
// requeue callback (a queueRetry-shaped item) and cleared.
// Completed marks and live claims are left untouched. Returns the
// swept keys.
function sweepExpiredClaims(state, { now = Date.now(), ttlMs = claimTtlMs(), requeue = null } = {}) {
  const claims = claimsOf(state);
  const swept = [];
  for (const [key, c] of Object.entries(claims)) {
    if (!c || c.status !== 'claimed') continue;
    if (now - (c.claimedAt || 0) <= ttlMs) continue;
    const sep = key.indexOf(':');
    const channel = key.slice(0, sep);
    const ts = key.slice(sep + 1);
    if (typeof requeue === 'function') {
      requeue({
        channel,
        m: { ts },
        msgTs: c.msgTs || ts,
        agentId: c.agentId,
        // US-FW-075 (US-155): a recovered natural directive's claim
        // may hold the plain message while execution needs the
        // delegation header — requeue in executable form.
        text: ensureDelegationHeader(c.text || '', c.agentId),
        requeues: c.requeues || 0,
        attempts: c.attempts || 0,
      });
    }
    delete claims[key];
    swept.push(key);
    console.log(`[directiveClaims] swept expired claim ${key} (claimer ${c.claimer || 'unknown'}, claimed ${new Date(c.claimedAt || 0).toISOString()}) — directive returned to the retry queue`);
  }
  return swept;
}

module.exports = {
  DEFAULT_CLAIM_TTL_MS,
  claimTtlMs,
  claimKey,
  tryClaim,
  completeClaim,
  releaseClaim,
  liveClaim,
  sweepExpiredClaims,
};
