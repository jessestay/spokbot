// engine/directiveFinalize.js — Phase F (Vikunja #789): the shared
// directive finalize machinery.
//
// Through Phase B this code lived inside engine/directivePoll.js and
// only the poller could run it: validation of a delegation result,
// posting the validated reply, the verification queue, task auto-link,
// agent-health bookkeeping, and the retry / dead-letter / auto-requeue
// machinery that decides what an unresolved directive's fate is.
//
// Phase F gives the work a second driver — the engine's intake cycle —
// so the machinery is extracted here VERBATIM (same predicates, same
// order, same bookkeeping) and shared. There is exactly ONE
// implementation of the evidence gate and the retry semantics; the
// poller and the engine cycle both call it. Do not fork it back.
//
// The only coupling the machinery needs is "resolve an agent ID to its
// module" (the drains). That is injected via init(), the same pattern
// utils/delegation.js uses: the poller injects its loader, the engine
// injects the directive-workflow agent loader.
//
// Phase F additions (new behavior, kept beside the machinery it uses):
//   - consumeSettledIntakeRecords: the engine-side finalize loop. Lists
//     settled intake records (completed/failed, not yet finalized),
//     runs each through finalizeDelegation with the record's result
//     (null for failed), and marks the record finalized. Roadblock
//     records are consumed silently — the poller's roadblock branch is
//     fire-and-forget and the engine mirrors that.
//   - adoptOrphanedIntakeRecords: the fallback poller's adoption step.
//     Records a dead engine left unsettled past the stale threshold are
//     force-settled as failed so the consume stage routes them into
//     the retry machinery — no directive is stranded by an engine death.
'use strict';

const fs = require('fs');
const path = require('path');
const { logEngineGap } = require('./engineGap');
const { suggestCollaboration } = require('./collaboration');
const { tryClaim, completeClaim, releaseClaim } = require('./directiveClaims');

// Runtime state resolves through instancePaths (US-FW-001): the state
// dir (slack-agents/.state by default), never the source tree.
const VERIFY_PATH = require('../utils/instancePaths').statePath('.directive-verify-state.json');
const AGENT_HEALTH_PATH = require('../utils/instancePaths').statePath('.agent-health.json');

// ─── Agent resolution (injected) ─────────────────────────────────────
let _getAgent = null;
let _agentIds = [];
let _regenerateReply = null;
function init({ getAgent, agentIds, regenerateReply } = {}) {
  if (typeof getAgent === 'function') _getAgent = getAgent;
  if (Array.isArray(agentIds)) _agentIds = agentIds.slice();
  if (typeof regenerateReply === 'function') _regenerateReply = regenerateReply;
}
function resolveAgent(agentId) {
  if (!_getAgent) throw new Error('directiveFinalize.init({ getAgent, agentIds }) was never called');
  return _getAgent(agentId);
}
function knownAgentIds() { return _agentIds; }

// Verify a Slack post actually landed (read-after-write).
// ROOT-CAUSE FIX (Oct 6, 2026): The poller logged "Posted validated reply"
// without checking. In the CCO workshop test the thread had 0 replies despite
// the success log. This reads back the thread (or channel) and confirms a
// message with the posted ts exists before the directive is marked complete.
async function verifyPostLanded(client, channelId, threadTs, postedTs) {
  if (!postedTs) return false;
  try {
    let messages = [];
    if (threadTs) {
      const res = await client.conversations.replies({
        channel: channelId, ts: threadTs, limit: 10,
      });
      messages = res.messages || [];
    } else {
      const res = await client.conversations.history({
        channel: channelId, limit: 10,
      });
      messages = res.messages || [];
    }
    return messages.some(m => m.ts === postedTs);
  } catch (e) {
    console.error(`[directivePoll] post verification readback failed:`, e.message);
    return false;
  }
}

function queueForVerification(directiveText, agentId, result) {
  // Queue EVERY directive for verification, not just pattern-matched ones.
  // The verifier extracts artifacts (URLs, post IDs, task refs) from the
  // agent's response and checks them against external systems.
  let verifyState;
  try { verifyState = JSON.parse(fs.readFileSync(VERIFY_PATH, 'utf8')); }
  catch { verifyState = { pending: [], verified: [], failed: [] }; }
  if (!verifyState.pending) verifyState.pending = [];

  verifyState.pending.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    agentId: agentId,
    directive: directiveText.slice(0, 500),
    response: (result?.response || '').slice(0, 2000),
    evidence: (result?.evidence || '').slice(0, 500),
    timestamp: Date.now()
  });

  // Keep pending bounded
  if (verifyState.pending.length > 200) {
    verifyState.pending = verifyState.pending.slice(-200);
  }

  fs.mkdirSync(path.dirname(VERIFY_PATH), { recursive: true });
  fs.writeFileSync(VERIFY_PATH, JSON.stringify(verifyState, null, 2));
  console.log(`[directivePoll] queued for external verification: ${agentId}`);
}

// HEALTH TRACKING (Oct 4, 2026 — architectural fix):
// The self-healer was blind because nothing ever updated these counters.
// Every directive outcome per agent is tracked:
//   - directivesReceived: incremented when a directive is routed to the agent
//   - directivesCompleted: incremented when the agent returns validated evidence
//   - directivesFailed: incremented on timeout, error, or no-evidence after retries
//   - lastActivity: timestamp of last directive handled
//   - consecutiveFailures: reset on success, incremented on failure
function updateAgentHealth(agentId, outcome) {
  // outcome: 'received' | 'completed' | 'failed'
  try {
    let health = {};
    try { health = JSON.parse(fs.readFileSync(AGENT_HEALTH_PATH, 'utf8')); } catch {}
    if (!health[agentId]) {
      health[agentId] = {
        agentId, directivesReceived: 0, directivesCompleted: 0,
        directivesFailed: 0, lastActivity: null, consecutiveFailures: 0,
        status: 'unknown',
      };
    }
    const h = health[agentId];
    const now = new Date().toISOString();
    if (outcome === 'received') {
      h.directivesReceived++;
      h.lastActivity = now;
    } else if (outcome === 'completed') {
      h.directivesCompleted++;
      h.consecutiveFailures = 0;
      h.lastActivity = now;
      h.status = 'healthy';
    } else if (outcome === 'failed') {
      h.directivesFailed++;
      h.consecutiveFailures = (h.consecutiveFailures || 0) + 1;
      h.lastActivity = now;
      h.status = h.consecutiveFailures >= 3 ? 'failing' : 'degraded';
    }
    h.lastChecked = now;
    fs.mkdirSync(path.dirname(AGENT_HEALTH_PATH), { recursive: true });
    fs.writeFileSync(AGENT_HEALTH_PATH, JSON.stringify(health, null, 2));
  } catch (e) {
    console.error(`[directivePoll] Health update failed for ${agentId}:`, e.message);
  }
}

// AUTO-LINK: Every Slack directive creates or updates a Vikunja task.
// This is the engine fix that makes staleness impossible — writeback is a
// POST-CONDITION of delegation, not optional agent behavior.
//
// P1.5 (Oct 12, 2026): the old version only matched tasks whose title
// started with an [AGENT] prefix that almost no task has — so directives
// silently never wrote back (e.g. #46: one comment, from the self-healer,
// Oct 10). The "create a directive-tracking task" fallback was promised in
// the comment but never implemented. New resolution order:
//   1. Explicit task reference in the directive text (task #N) wins.
//   2. The agent's most recently updated active task, matched by ASSIGNEE
//      (Vikunja usernames are lowercase), not title prefix.
//   3. Create a per-agent directive-log task and comment there.
async function linkDirectiveToTask(agentId, directiveText, responseText) {
  const vikunjaToken = process.env.VIKUNJA_TOKEN;
  const vikunjaUrl = process.env.VIKUNJA_URL || 'http://127.0.0.1:3456';
  if (!vikunjaToken) return null;

  const comment = `[Directive ${new Date().toISOString()}]\n` +
    `Directive: ${directiveText.slice(0, 300)}\n` +
    `Response: ${(responseText || 'No response').slice(0, 500)}`;

  async function postComment(taskId) {
    const res = await fetch(`${vikunjaUrl}/api/v1/tasks/${taskId}/comments`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${vikunjaToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ comment })
    });
    if (!res.ok) throw new Error(`comment PUT -> ${res.status}`);
    console.log(`[directivePoll] Auto-linked directive to task #${taskId} for ${agentId}`);
    return taskId;
  }

  try {
    // 1. Explicit task reference wins.
    const refMatch = directiveText.match(/task\s*#?(\d+)/i);
    if (refMatch) {
      return await postComment(parseInt(refMatch[1], 10));
    }

    // 2. Agent's most recently updated active task (by assignee).
    // P1.6: skip WIP-cap parked tasks — writeback goes to actionable work.
    const who = agentId.toLowerCase();
    const DORMANT_RE = /hold-001|on hold|\bparked\b|guardrail/i;
    for (const pid of [2, 16]) {
      const res = await fetch(`${vikunjaUrl}/api/v1/projects/${pid}/tasks`, {
        headers: { 'Authorization': `Bearer ${vikunjaToken}` }
      });
      if (!res.ok) continue;
      const data = await res.json();
      const tasks = Array.isArray(data) ? data : (data.tasks || []);

      const mine = tasks
        .filter(t => !t.done && !DORMANT_RE.test(`${t.title || ''} ${t.description || ''}`) && (t.assignees || [])
          .some(a => (a.username || '').toLowerCase() === who))
        .sort((a, b) => new Date(b.updated) - new Date(a.updated));

      if (mine.length > 0) {
        return await postComment(mine[0].id);
      }
    }

    // 3. Last resort: create the per-agent directive-log task.
    const createRes = await fetch(`${vikunjaUrl}/api/v1/projects/2/tasks`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${vikunjaToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: `[${agentId.toUpperCase()}] Directive log`,
        description: 'Auto-created: every CEO directive to this agent is logged here as a comment with the agent response.',
      }),
    });
    if (createRes.ok) {
      const created = await createRes.json();
      return await postComment(created.id);
    }
    console.error(`[directivePoll] Auto-link: could not create directive-log task (HTTP ${createRes.status})`);
  } catch (e) {
    console.error(`[directivePoll] Auto-link failed for ${agentId}:`, e.message);
  }
  return null;
}

// RETRY QUEUE (Oct 11, 2026 — root-cause fix): the scan-phase watermark
// advances for non-directive messages WHILE queued delegations are still
// running. When a delegation then fails (garbled output, null result,
// finalize throw), the directive sits BELOW the watermark, so the "retry
// next cycle" comment was a lie — the directive was silently swallowed.
// Fix: unresolved directives go into state._pendingRetry (with their full
// text), and the cycle drains that list at the start of every run,
// INDEPENDENT of the watermark. Three consecutive failures dead-letter
// the directive.
const MAX_PENDING_RETRY = 50;
// AUTO-REQUEUE (Oct 15, 2026): dead-lettered directives resurrect after a
// cooldown, up to MAX_REQUEUES times (~4h of coverage), then stay dead.
const REQUEUE_COOLDOWN_MS = 30 * 60 * 1000;
const MAX_REQUEUES = 8;
// DEAD-LETTER CAP (Phase 1 slice 2, Nov 21, 2026): the soak's v2
// directive burned 16+ executions over 28 hours — 3 failures per
// cycle, then up to MAX_REQUEUES resurrections with a fresh budget
// each (up to 27 executions) — and died silently. The per-cycle
// machinery (US-117: dead-letter after 3 consecutive failures,
// auto-requeue after cooldown) stays exactly as pinned by its tests;
// what the cap adds is a LIFETIME bound counted across every cycle:
// the attempt counter rides through the retry queue and every
// resurrection, and at MAX_DIRECTIVE_ATTEMPTS failed executions the
// death is FINAL — no requeueAt is stamped, the drain never
// resurrects it, and a visible failure notice is posted in the
// originating channel (postDeadLetterNotice). Six = one full US-117
// cycle (initial attempt + 3 queued retries = 4 executions,
// dead-letter, resurrection) plus two further failed executions in
// the second life. A transient-cause death (model down, gateway
// restart — the outage case US-117 exists for) is cured by the
// resurrection itself: the resurrected attempt runs at least one
// 30-minute cooldown later, in a new window. If it and its first
// retry still fail, the cause is not that transient and the failure
// is structural — a human re-scopes. Each attempt can hold the box's
// only inference slot for up to an hour at local budgets, so six
// also bounds one directive's worst-case slot cost.
// Legacy entries (no `final` flag, created before this cap) keep the
// AUTO-REQUEUE semantics above; the cap governs new failures.
const MAX_DIRECTIVE_ATTEMPTS = 6;
function queueRetry(state, item, strategyNoteText) {
  const key = `${item.channel}:${item.m.ts}`;
  if (!Array.isArray(state._pendingRetry)) state._pendingRetry = [];
  const existing = state._pendingRetry.find(e => e.channel === item.channel && e.ts === item.m.ts);
  if (!existing) {
    state._pendingRetry.push({
      channel: item.channel,
      ts: item.m.ts,
      msgTs: item.msgTs,
      agentId: item.agentId,
      text: ((item.text || '') + (strategyNoteText || '')).slice(0, 4000),
      requeues: item.requeues || 0,
      attempts: item.attempts || 0,
    });
    if (state._pendingRetry.length > MAX_PENDING_RETRY) {
      state._pendingRetry = state._pendingRetry.slice(-MAX_PENDING_RETRY);
    }
    console.log(`[directivePoll] queued for retry: ${key} (${item.agentId})`);
  } else if (strategyNoteText && !existing.text.includes('[RETRY')) {
    // #807 US-P3.3: a retried directive carries the strategy re-route
    // note so the next attempt changes approach instead of re-running
    // the failed one verbatim.
    existing.text = (existing.text + strategyNoteText).slice(0, 4000);
  }
  // The attempt count only ever moves forward (a stale re-queue from a
  // parallel path must not reset the cap).
  if (existing && (item.attempts || 0) > (existing.attempts || 0)) {
    existing.attempts = item.attempts;
  }
}
function dropPendingRetry(state, channel, ts) {
  if (Array.isArray(state._pendingRetry)) {
    state._pendingRetry = state._pendingRetry.filter(e => !(e.channel === channel && e.ts === ts));
  }
}
// Drain state._pendingRetry into the delegation queue. client may be null
// in tests (agent.init is best-effort anyway).
// Phase 4 (US-FW-040): the drain CLAIMS each entry before pushing
// it (engine/directiveClaims.js). The claim is what stops the
// channel scan later in the same cycle — and any other driver —
// from executing the same directive a second time (Phase 3's
// battery A double execution). An entry whose key is already
// claimed live, or marked completed, is not pushed: its owner
// (in flight, or done) is responsible for its future — a failure
// there re-enters through queueRetry as always.
function drainPendingRetry(state, client, pendingDelegations, { claimer = 'drain' } = {}) {
  if (Array.isArray(state._pendingRetry) && state._pendingRetry.length) {
    console.log(`[directivePoll] draining ${state._pendingRetry.length} retry-queued directive(s)`);
    for (const e of state._pendingRetry) {
      const agent = knownAgentIds().includes(e.agentId) ? resolveAgent(e.agentId) : null;
      if (!agent || typeof agent.handleDelegation !== 'function') {
        console.log(`[directivePoll] retry drop (no agent): ${e.channel}:${e.ts}`);
        continue;
      }
      const claimOutcome = tryClaim(state, {
        channel: e.channel, ts: e.ts, claimer,
        item: { agentId: e.agentId, msgTs: e.msgTs, text: e.text, requeues: e.requeues || 0, attempts: e.attempts || 0 },
      });
      if (claimOutcome === 'held' || claimOutcome === 'completed') {
        console.log(`[directivePoll] retry drain: ${e.channel}:${e.ts} already ${claimOutcome} — not pushed`);
        continue;
      }
      if (typeof agent.init === 'function') {
        try { agent.init({ client }); } catch (_) { /* already inited */ }
      }
      // 'received' was already counted at first scan — don't double-count.
      pendingDelegations.push({
        channel: e.channel,
        m: { ts: e.ts },
        text: e.text,
        msgTs: e.msgTs,
        agentId: e.agentId,
        agent,
        isRetry: true,
        requeues: e.requeues || 0,
        attempts: e.attempts || 0,
      });
    }
  }
  // Items that fail to finalize are re-queued by queueRetry(); clear the
  // drained set now so only failures survive into next cycle.
  state._pendingRetry = [];
}

// RECEIPT SUMMARY (Phase A, US-A3 — Vikunja #789): when a directive
// dead-letters, summarize what the dying attempt actually DID from its
// tool receipts (the receipts ledger at MACF_RECEIPTS_FILE, filtered to
// this agent at or after the directive's timestamp). The summary rides
// on the dead-letter entry and is placed ahead of the assignment text
// when the entry is requeued, so the fresh attempt starts oriented.
// Artifacts are claimed only from successful receipts (see
// utils/receiptSummary.js); an attempt that completed no tool work says
// so plainly. Ledger read failures omit the summary rather than
// fabricating one.
function buildReceiptSummary(agentId, msgTs) {
  try {
    const { readAllReceipts } = require('./receipts');
    const { summarizeReceipts } = require('../utils/receiptSummary');
    const sinceMs = (parseFloat(msgTs) || 0) * 1000;
    const attemptReceipts = readAllReceipts().filter(r =>
      r && r.agentId === agentId && (Date.parse(r.ts) || 0) >= sinceMs);
    return summarizeReceipts(attemptReceipts);
  } catch (e) {
    console.error(`[directivePoll] receipt summary unavailable for ${agentId}:`, e.message);
    return undefined;
  }
}

// Record a terminal-failure attempt. After 3 consecutive failures the
// directive is dead-lettered (watermark advanced); otherwise it is queued
// for retry next cycle. Returns true when dead-lettered.
//
// DEAD-LETTER CAP (Phase 1 slice 2): the lifetime attempt count
// (item.attempts, carried through the retry queue and resurrections)
// decides whether a dead-letter is FINAL. Below the cap the entry is
// the classic US-117 one (fullText + requeueAt, resurrectable). At
// MAX_DIRECTIVE_ATTEMPTS the entry is stamped final with NO
// requeueAt, the drain can never resurrect it, and the caller
// (finalizeDelegation) posts the visible failure notice.
function recordRetryFailure(state, item, reason, healthFn, extra) {
  const onHealth = healthFn || updateAgentHealth;
  const { channel, m, text, msgTs, agentId } = item;
  // Phase 4 (US-FW-040): recording a failure hands the directive's
  // future to the retry/dead-letter machinery — release the
  // execution claim here, at the choke point every failure path
  // (finalize's failWithNotice included) funnels through, so the
  // owner's next pickup can claim at once.
  releaseClaim(state, { channel, ts: m.ts });
  const retryKey = `${channel}:${m.ts}`;
  const retries = (state._retries || {})[retryKey] || 0;
  const attempts = (item.attempts || 0) + 1;
  if (retries >= 3 || attempts >= MAX_DIRECTIVE_ATTEMPTS) {
    const isFinal = attempts >= MAX_DIRECTIVE_ATTEMPTS;
    console.log(`[directivePoll] ${agentId} directive failed ${attempts}x lifetime (${reason}) — dead-lettering${isFinal ? ' FINAL (no auto-requeue)' : ''} (advancing watermark)`);
    if (!state._deadLetter) state._deadLetter = [];
    const deadLetterEntry = {
      channel, ts: m.ts, agentId,
      text: (text || '').slice(0, 200),
      // AUTO-REQUEUE (Oct 15, 2026 — Jesse's order): a dead-letter is no
      // longer a silent grave. The full text + a cooldown timestamp are
      // stored so drainDeadLetterRequeues() can resurrect the directive on a
      // later cycle without any human re-issue, up to MAX_REQUEUES times.
      // Phase 1 slice 2: a FINAL entry (lifetime cap reached) deliberately
      // gets NO requeueAt — its death is terminal (see the cap above).
      fullText: (text || '').slice(0, 4000),
      msgTs,
      requeues: item.requeues || 0,
      attempts,
      failedAt: new Date().toISOString(),
      reason,
    };
    if (isFinal) {
      deadLetterEntry.final = true;
    } else {
      deadLetterEntry.requeueAt = new Date(Date.now() + REQUEUE_COOLDOWN_MS).toISOString();
    }
    // #807 US-P3.2: a dead-letter carries the postcondition set and the
    // observed failures, so any retry (auto or human) starts from the
    // exact gap — not a 200-char summary of the ask.
    if (extra && Array.isArray(extra.postconditions)) deadLetterEntry.postconditions = extra.postconditions;
    if (extra && Array.isArray(extra.postconditionFailures)) deadLetterEntry.postconditionFailures = extra.postconditionFailures;
    // CEO BUILD 9: a parked directive files its own ticket (drained by
    // drainParkTickets) and keeps the last run's salvaged partial work,
    // so whoever picks it up starts from the failure, not from zero.
    deadLetterEntry.parkTicket = { status: 'queued' };
    if (extra && typeof extra.salvage === 'string' && extra.salvage.trim()) {
      deadLetterEntry.salvage = extra.salvage.slice(0, 2000);
    }
    const receiptSummary = buildReceiptSummary(agentId, msgTs);
    if (receiptSummary) deadLetterEntry.receiptSummary = receiptSummary;
    state._deadLetter.push(deadLetterEntry);
    // DEAD-LETTER ALARM (Oct 12, 2026 — CEO mechanism repair): a dead-letter
    // used to exist only inside this state file, invisible until someone
    // grepped it. Raise a CEO-visible engine gap in the same cycle.
    try {
      logEngineGap(
        'directive_dead_letter',
        `${agentId} directive dead-lettered${isFinal ? ' FINAL' : ''} after ${attempts} lifetime failed attempt(s) (${reason}): ${(text || '').slice(0, 140)}`,
        'directivePoll'
      );
    } catch {}
    if (msgTs > parseFloat(state[channel] || '0')) state[channel] = m.ts;
    if (state._retries) delete state._retries[retryKey];
    dropPendingRetry(state, channel, m.ts);
    onHealth(agentId, 'failed');
    return true;
  }
  if (!state._retries) state._retries = {};
  state._retries[retryKey] = retries + 1;
  console.log(`[directivePoll] Retry ${retries + 1}/3 for ${agentId} directive (${reason})`);
  // #807 US-P3.3: from the second failure onward (or whenever concrete
  // postcondition gaps are known), the retry carries a strategy-change
  // note built from the observed failure.
  // CEO BUILD 9: the note also carries the failed run's SALVAGE (the
  // partial work Build 7 rescued) so the next attempt builds on it
  // instead of redoing it, and the final retry narrows scope: a
  // partial verified deliverable beats another full-scope death.
  const noteParts = [];
  if (retries >= 1 || (extra && Array.isArray(extra.postconditionFailures) && extra.postconditionFailures.length)) {
    try {
      noteParts.push(require('./directivePostconditions').strategyNote(reason, (extra && extra.postconditionFailures) || [], retries + 2));
    } catch { /* note is an enhancement */ }
  }
  const salvageText = extra && typeof extra.salvage === 'string' ? extra.salvage.trim() : '';
  if (salvageText) {
    noteParts.push(`\n\n[PRIOR ATTEMPT'S PARTIAL WORK \u2014 build on this, do not redo it:\n${salvageText.slice(0, 1200)}]`);
  }
  // The FINAL ATTEMPT note rides on the last retry the cap allows:
  // historically keyed to the per-cycle counter (retries >= 2), now
  // also — and primarily — to the lifetime cap: the attempt being
  // queued is the final one when attempts + 1 reaches the cap.
  if (retries >= 2 || attempts >= MAX_DIRECTIVE_ATTEMPTS - 1) {
    noteParts.push('\n\n[FINAL ATTEMPT: narrow the scope \u2014 produce the deliverable from what you already have. A partial verified deliverable beats another full-scope failure.]');
  }
  const note = noteParts.length ? noteParts.join('') : null;
  queueRetry(state, { ...item, attempts }, note);
  return false;
}

// AUTO-REQUEUE DRAIN (Oct 15, 2026 — Jesse's order: "when a job dies,
// nothing picks it back up" was the architectural flaw). Dead-lettered
// directives whose cooldown has elapsed re-enter the delegation queue with a
// fresh 3-attempt budget and an incremented requeue count. Entries that have
// exhausted MAX_REQUEUES stay in _deadLetter permanently (the dead-letter
// alarm already fired when they first died). Watermark-independent, like
// _pendingRetry: the directive sits below the watermark by design.
// Phase 1 slice 2: entries stamped `final: true` (the dead-letter cap)
// are NEVER drained — they stay for the park ticket / human re-issue.
function drainDeadLetterRequeues(state, client, pendingDelegations, now = Date.now(), { claimer = 'drain' } = {}) {
  if (!Array.isArray(state._deadLetter) || !state._deadLetter.length) return 0;
  let drained = 0;
  const remaining = [];
  for (const e of state._deadLetter) {
    const requeues = e.requeues || 0;
    const due = e.requeueAt && Date.parse(e.requeueAt) <= now;
    if (e.final || !due || requeues >= MAX_REQUEUES || !e.fullText) {
      if (due && requeues >= MAX_REQUEUES && !e.finalLogged) {
        console.log(`[directivePoll] permanently dead-lettered after ${requeues} requeues: ${e.channel}:${e.ts} (${e.agentId})`);
        e.finalLogged = true;
      }
      remaining.push(e);
      continue;
    }
    const agent = knownAgentIds().includes(e.agentId) ? resolveAgent(e.agentId) : null;
    if (!agent || typeof agent.handleDelegation !== 'function') {
      remaining.push(e);
      continue;
    }
    // Phase 4 (US-FW-040): claim before resurrecting, exactly like
    // the retry drain — a live claim or a completed mark means
    // another path owns (or finished) this directive; the entry is
    // consumed either way, since that owner's failure path files
    // its own fresh retry/dead-letter record.
    const claimOutcome = tryClaim(state, {
      channel: e.channel, ts: e.ts, claimer,
      item: { agentId: e.agentId, msgTs: e.msgTs, text: e.fullText, requeues, attempts: e.attempts || 0 },
    });
    if (claimOutcome === 'held' || claimOutcome === 'completed') {
      console.log(`[directivePoll] dead-letter drain: ${e.channel}:${e.ts} already ${claimOutcome} — not resurrected`);
      continue;
    }
    if (typeof agent.init === 'function') {
      try { agent.init({ client }); } catch (_) { /* already inited */ }
    }
    if (state._retries) delete state._retries[`${e.channel}:${e.ts}`];
    pendingDelegations.push({
      channel: e.channel,
      m: { ts: e.ts },
      // US-A3.2: the previous attempt's receipt summary leads the
      // requeued text, ahead of the original assignment, so the fresh
      // attempt starts oriented about what was already done.
      text: e.receiptSummary ? `${e.receiptSummary}\n\n${e.fullText}` : e.fullText,
      msgTs: e.msgTs,
      agentId: e.agentId,
      agent,
      isRetry: true,
      requeues: requeues + 1,
      attempts: e.attempts || 0,
    });
    drained++;
    console.log(`[directivePoll] auto-requeue ${requeues + 1}/${MAX_REQUEUES} after cooldown: ${e.channel}:${e.ts} (${e.agentId})`);
  }
  state._deadLetter = remaining;
  return drained;
}

// Verifiable evidence must appear in the reply text itself as an externally
// checkable reference. A free-form evidence string is only a claim marker;
// it is not verification and never satisfies this predicate by itself.
function hasVerifiableEvidenceIn(text) {
  const value = String(text || '');
  return /https?:\/\/[^\s]+/.test(value) ||  // URL
    /\b\d{15,20}\b/.test(value) ||             // Post ID
    /\b\d+\s*(likes|views|clicks|signups|comments|shares)\b/i.test(value); // Metrics
}

// Count real, successful tool executions recorded in the receipts ledger
// for this agent at or after the directive timestamp. Ledger read errors
// fail closed to zero rather than manufacturing evidence.
function countToolReceiptsSince(agentId, sinceMs) {
  try {
    const { readAllReceipts } = require('./receipts');
    const since = Number(sinceMs) || 0;
    return readAllReceipts().filter(r =>
      r && r.agentId === agentId &&
      (Date.parse(r.ts) || 0) >= since &&
      r.status === 'ok'
    ).length;
  } catch {
    return 0;
  }
}


// US-FW-099 (US-179): one assessment for the finalize evidence gate.
// A completed sub-result's successful structured tool executions
// (counted by the US-176 counter, the single definition) are
// verifiable evidence; sub prose, bare task IDs, and markers are not.
function assessVerifiableEvidence({ responseText, parentReceiptCount, subResults } = {}) {
  if (hasVerifiableEvidenceIn(responseText || '')) return { hasVerifiableEvidence: true, basis: 'response-text' };
  if ((Number(parentReceiptCount) || 0) > 0) return { hasVerifiableEvidence: true, basis: 'tool-receipts' };
  const subs = Array.isArray(subResults) ? subResults : [];
  try {
    const { countSubResultEvidence } = require('../utils/orchestrationEvidence');
    if (countSubResultEvidence(subs) > 0) return { hasVerifiableEvidence: true, basis: 'sub-result-work' };
  } catch { /* fail closed to the text checks below */ }
  for (const sub of subs) {
    if (sub && sub.result && hasVerifiableEvidenceIn(sub.result.response || '')) {
      return { hasVerifiableEvidence: true, basis: 'sub-result-text' };
    }
  }
  return { hasVerifiableEvidence: false, basis: null };
}

function hasEvidenceMarker(result) {
  return !!(result && typeof result.evidence === 'string' && result.evidence.trim().length > 0);
}

// The run's full receipt list (same window countToolReceiptsSince
// counts: this agent, at or after the directive's timestamp).
// Phase 4 (US-FW-041): the reply-grounding check judges the final
// reply against these. Ledger read errors fail closed to an empty
// list — no receipts, no tool-work claims may stand.
function getRunReceipts(agentId, sinceMs) {
  try {
    const { readAllReceipts } = require('./receipts');
    const since = Number(sinceMs) || 0;
    return readAllReceipts().filter(r =>
      r && r.agentId === agentId && (Date.parse(r.ts) || 0) >= since);
  } catch {
    return [];
  }
}

// ─── REPLY GROUNDING (Phase 4, US-FW-041) ────────────────────────
//
// Before the validated reply is posted, its action claims are
// checked against the run's receipts (utils/replyGrounding.js).
// An unbacked claim ("verified by reading the file back" with no
// fileRead receipt — battery B) triggers ONE regeneration with
// the receipts listed in context; a rewrite that is still
// ungrounded, or a regenerator that fails/times out, lands on
// the deterministic factual fallback line built from the
// receipts. The directive still completes — the work is done;
// only its description was wrong. MACF_REPLY_GROUNDING=off
// disables the whole step. The regenerator is injectable via
// init({ regenerateReply }) for tests; the default is one chat()
// call raced against MACF_REPLY_GROUNDING_REGEN_TIMEOUT_MS
// (default 120s) so a hung model can never wedge finalization.
const REPLY_GROUNDING_TIMEOUT_MS = () => {
  const v = Number(process.env.MACF_REPLY_GROUNDING_REGEN_TIMEOUT_MS);
  return Number.isFinite(v) && v > 0 ? v : 120000;
};

async function defaultRegenerateReply({ agentId, directiveText, originalReply, violations, receiptLines }) {
  const { chat } = require('../utils/anthropic');
  const systemPrompt = 'You rewrite an agent\'s directive reply so it claims ONLY work backed by its tool receipts. Keep the reply\'s routing header line ([from: X → Y]) if present. Be plain and brief. Never claim an action that has no receipt listed.';
  const userMessage = [
    `Directive: ${String(directiveText || '').slice(0, 1000)}`,
    '',
    `Original reply (contains claims with no matching receipt: ${violations.map(v => v.family).join(', ')}):`,
    String(originalReply || '').slice(0, 2000),
    '',
    'Tool work actually recorded for this run (receipts):',
    receiptLines.length ? receiptLines.map(l => `- ${l}`).join('\n') : '- (none)',
    '',
    'Rewrite the reply claiming only the recorded work. If the original described results the receipts do support, keep those facts; drop or correct every unbacked action claim.',
  ].join('\n');
  const text = await chat({ systemPrompt, userMessage, model: 'smart', maxTokens: 400 });
  return typeof text === 'string' ? text.trim() : '';
}

// US-FW-093 / US-173: the final-post choice. When a team package
// was resolved, the package IS the final reply — including the
// all-gaps package (no usable leg): re-run 16's guard required a
// non-empty includedAgentIds, so the worst runs fell back to the
// coordinator's own prose claiming the work was done. With no
// package resolved, the reply posts unchanged.
function chooseFinalPostText({ postText, resolved } = {}) {
  if (resolved && resolved.usedPackage && typeof resolved.text === 'string') return resolved.text;
  return postText;
}

async function groundReplyText({ item, responseText, directiveSinceMs, subResults }) {
  if (process.env.MACF_REPLY_GROUNDING === 'off') return responseText;
  const { checkReplyGrounding, buildGroundedFallback, describeReceipts } = require('../utils/replyGrounding');
  const receipts = getRunReceipts(item.agentId, directiveSinceMs);
  // Gate 2 #7: the run's sub-delegation record rides along — a reply
  // may credit another agent ONLY with a completed sub-result here.
  const groundingOpts = { delegations: Array.isArray(subResults) ? subResults : [], selfAgentId: item.agentId, directiveText: item.text };
  const first = checkReplyGrounding(responseText, receipts, groundingOpts);
  if (first.ok) return responseText;
  console.log(`[directivePoll] ${item.agentId} reply claims unreceipted work (${first.violations.map(v => `${v.family}: "${v.excerpt}"`).join('; ')}) — regenerating grounded`);
  const receiptLines = describeReceipts(receipts);
  try {
    const regen = _regenerateReply || defaultRegenerateReply;
    const timeoutMs = REPLY_GROUNDING_TIMEOUT_MS();
    const regenerated = await Promise.race([
      regen({ agentId: item.agentId, directiveText: item.text, originalReply: responseText, violations: first.violations, receiptLines }),
      new Promise((_, reject) => setTimeout(() => reject(new Error(`grounding regeneration timed out after ${timeoutMs}ms`)), timeoutMs)),
    ]);
    if (typeof regenerated === 'string' && regenerated.trim()) {
      const second = checkReplyGrounding(regenerated, receipts, groundingOpts);
      if (second.ok) {
        console.log(`[directivePoll] ${item.agentId} grounded regeneration accepted`);
        return regenerated;
      }
      console.log(`[directivePoll] ${item.agentId} regeneration still ungrounded (${second.violations.map(v => v.family).join(', ')}) — falling back to the factual line`);
    }
  } catch (e) {
    console.error(`[directivePoll] ${item.agentId} grounding regeneration failed (${e.message}) — falling back to the factual line`);
  }
  return buildGroundedFallback(receipts);
}

// Sanitize a reply for posting while preserving a leading [from: X → Y]
// routing header. sanitizeForSlack removes an entire first line when it
// starts with that header, which would also delete body text sharing the
// line; detach and restore only the header token before sanitizing.
function sanitizePostText(raw) {
  const { sanitizeForSlack } = require('../utils/delegation');
  const text = String(raw || '');
  const header = text.match(/^\s*(\[from:\s*[^\]]+?(?:\u2192|->)[^\]]+?\])\s*/i);
  if (!header) return sanitizeForSlack(text);
  const body = sanitizeForSlack(text.slice(header[0].length));
  return body ? `${header[1]} ${body}` : header[1];
}

// DEAD-LETTER NOTICE (Phase 1 slice 2): when a directive hits the
// attempt cap and dead-letters FINAL, post a plain-language failure
// notice into the originating channel, threaded on the directive
// itself. The soak's deaths were silent — the entry sat in a state
// file and an internal gap log while the channel that issued the
// directive heard nothing for 28 hours. Internal reason codes are
// mapped to plain language; the code itself never reaches the channel.
// Best-effort by contract: returns true when posted, false otherwise,
// and never throws (a failed notice must not break finalization — the
// dead-letter entry, park ticket, and engine-gap alarm still stand).
const FAILURE_REASON_TEXT = {
  no_result: 'the agent produced no usable result',
  garbled_output: 'the agent\u2019s output was not usable',
  empty_response: 'the agent returned an empty reply',
  unexecuted_tool_markup: 'the agent described tool calls instead of running them',
  missing_artifacts: 'the promised deliverable was not produced',
  no_evidence_after_3_retries: 'no verifiable evidence of completed work was produced',
};
async function postDeadLetterNotice(client, item, reason) {
  if (!client || !client.chat || typeof client.chat.postMessage !== 'function') return false;
  const directiveLine = String((item && item.text) || '').split('\n')[0].slice(0, 200);
  const reasonText = FAILURE_REASON_TEXT[reason] || 'the agent could not complete it';
  const text = [
    ':warning: Directive failed \u2014 parked for human review.',
    `> ${directiveLine}`,
    `It was attempted ${MAX_DIRECTIVE_ATTEMPTS} times and will not be retried automatically. Final failure: ${reasonText}. It is recorded in the dead-letter store with a park ticket, so a human can re-scope or re-issue it.`,
  ].join('\n');
  try {
    await client.chat.postMessage({
      channel: item.channel,
      thread_ts: item.m && item.m.ts,
      text,
      unfurl_links: false,
    });
    console.log(`[directivePoll] posted dead-letter notice for ${item.channel}:${item.m && item.m.ts} (${item.agentId})`);
    return true;
  } catch (e) {
    console.error(`[directivePoll] dead-letter notice post failed for ${item.channel}:${item.m && item.m.ts}:`, e.message);
    return false;
  }
}

// US-168 / US-FW-088: the action classification the evidence contract
// in finalizeDelegation enforces, as one exported helper so the
// execution path (run context -> generateWithTools quality gate)
// applies the SAME classification when the work is generated — the
// gate and the judge can never disagree about what an action
// directive is. R-CEO-2 re-run 12: the finalize layer knew the
// directive required evidence, but the generation gate never heard
// it, and the US-136 memory-answer exception finalized every prose
// attempt as done.
const ACTION_DIRECTIVE_RE = /publish|send|launch|create|post to|execute/;
function requiresActionEvidence(text) {
  return ACTION_DIRECTIVE_RE.test(String(text || '').toLowerCase());
}

// Validate one delegation result, post the reply, update task/state.
// Runs serially in original message order. Returns 1 if the directive was
// resolved (posted or dead-lettered), 0 if it will retry next cycle.
async function finalizeDelegation(client, state, item, result) {
  const { channel, m, text, msgTs, agentId } = item;
  let processed = 0;
  // CEO BUILD 9: the run's salvaged partial work (Build 7) rides into
  // every retry this failure produces.
  const retryExtra = result && typeof result.salvage === 'string' && result.salvage.trim()
    ? { salvage: result.salvage }
    : {};

  // Phase 1 slice 2: every failure recording in this function goes
  // through here, so a FINAL dead-letter (lifetime cap reached) also
  // posts its visible in-channel notice in the same cycle it dies. A
  // non-final dead-letter (first US-117 death, still resurrectable)
  // deliberately gets no notice — it may yet complete on requeue, and
  // the notice is the "a human must look" signal.
  const failWithNotice = async (reason, extra) => {
    // US-FW-040: recordRetryFailure releases the execution claim —
    // every failure outcome hands the directive's future to the
    // retry/dead-letter machinery (or, for a final dead-letter,
    // to a human).
    if (recordRetryFailure(state, item, reason, undefined, extra)) {
      const entry = (state._deadLetter || []).find(e => e.channel === item.channel && e.ts === item.m.ts);
      if (entry && entry.final) await postDeadLetterNotice(client, item, reason);
    }
  };

  if (!result) {
    console.log(`[directivePoll] ${agentId} produced no result — skipping (will retry next cycle)`);
    // HEALTH: Null result (timeout/error) counts as a failure
    updateAgentHealth(agentId, 'failed');
    await failWithNotice('no_result');
    return processed;
  }

  // ROOT-CAUSE FIX: Poller is the sole poster. Agents return content,
  // poller validates BEFORE posting. This prevents empty "on it"
  // messages from ever reaching Slack.

  // CEO BUILD (Oct 22, 2026): normalize the EFFECTIVE result. A record
  // settled by the directive-work workflow carries the step output nested
  // ({ 'execute-directive': { completed, response, ... } }); the poller
  // shape carries it at top level. Every gate below must judge the real
  // step result, not the wrapper (audit F2).
  // NOV 2, 2026: the normalization moves ABOVE the two safety rejections.
  // They used to read only the top-level result.response, so for the
  // workflow shape both were silently skipped — the 2026-11-02 content
  // batch's retry emitted raw <tool_call> markup as its "response",
  // banked tavily receipts as evidence, and finalized as a COMPLETION
  // with no deliverable. The rejections now judge the effective
  // response exactly like the evidence/body gates already did.
  const stepResult = (result && typeof result === 'object' && typeof result.response !== 'string')
    ? (result['execute-directive'] || null)
    : null;
  const effectiveResult = stepResult || result || {};
  const responseText = effectiveResult?.response || '';

  // US-FW-072 (US-152): a result that REPORTS failure is a failure,
  // however it is packaged. execPM's generation-throw catch used to
  // return { completed:false, response:"…generation failed… will
  // retry on next tick.", evidence:"LLM failure: …" } — the response
  // string passed the body gate and the evidence string passed the
  // evidence gate, so the failure prose was posted as a validated
  // reply and the claim marked completed, with no retry ever queued
  // (persona campaign R-CEO-1, scored FAILS 2026-12-02). The
  // workflow settle path already honors completed/ok === false
  // (directiveWorkflow.js); the poller shape now does too, judged on
  // the EFFECTIVE result. An explicit roadblock is exempt: it is a
  // deliberate capability-escalation signal with its own handling
  // below, not a generation failure.
  if (!effectiveResult.roadblock && (effectiveResult.completed === false || effectiveResult.ok === false)) {
    const reason = (typeof effectiveResult.errorClass === 'string' && FAILURE_REASON_TEXT[effectiveResult.errorClass])
      ? effectiveResult.errorClass
      : 'no_result';
    console.log(`[directivePoll] ${agentId} result reports failure (completed/ok === false, errorClass ${effectiveResult.errorClass || 'none'}) — REJECTED as ${reason}, will retry`);
    updateAgentHealth(agentId, 'failed');
    await failWithNotice(reason, retryExtra);
    return processed;
  }

  // UNEXECUTED TOOL MARKUP REJECTION (#758): A reply that contains the
  // syntax of a tool call instead of a tool execution is not a deliverable.
  // Reject it before evidence or garble heuristics can reinterpret it.
  const { findUnexecutedCallSyntax } = require('../utils/anthropic');
  const unexecutedSyntax = responseText
    ? findUnexecutedCallSyntax(responseText)
    : null;
  if (unexecutedSyntax) {
    console.log(`[directivePoll] ${agentId} returned ${unexecutedSyntax} without executing it — REJECTED, will retry`);
    updateAgentHealth(agentId, 'failed');
    await failWithNotice('unexecuted_tool_markup', retryExtra);
    return processed;
  }

  // Validate the response content for verifiable evidence.
  // EVIDENCE FIX (Oct 5, 2026): Check sub-results too. When CMO delegates
  // to CCO via relay(), the actual deliverable (copy, links) lives in the
  // sub-result, not the CMO's wrapper response. Gating only on the main
  // response discarded completed sub-agent work and left CMO/CUXO at
  // 0 completions.
  const directiveSinceMs = (parseFloat(msgTs) || 0) * 1000;

  // GARBLED OUTPUT REJECTION (Oct 9, 2026): Reject incoherent LLM output
  // before it creates junk tasks or confuses the delegation chain.
  const { isGarbledOutput } = require('../utils/delegation');
  if (responseText && isGarbledOutput(responseText)) {
    console.log(`[directivePoll] ${agentId} produced garbled output — REJECTED, will retry`);
    console.log(`[directivePoll] Garbled text preview: ${responseText.slice(0, 100)}...`);
    // Don't mark as evidence, don't advance watermark — retry next cycle
    // via the _pendingRetry queue (watermark may already have moved past).
    updateAgentHealth(agentId, 'failed');
    await failWithNotice('garbled_output', retryExtra);
    return processed;
  }

  // Check sub-agent results for evidence (the actual deliverable often lives here)
  const subResultsForEvidence = (effectiveResult.subResults && Array.isArray(effectiveResult.subResults))
    ? effectiveResult.subResults
    : ((result.subResults && Array.isArray(result.subResults)) ? result.subResults : []);

  // CEO BUILD (Oct 22, 2026): EMPTY-BODY GATE (audit F2). The deliverable
  // is the response BODY — the text after the [from: X -> Y] header. A
  // header-only or trivial body is not a deliverable, no matter how many
  // tool receipts the run banked: receipts prove the agent MOVED, not that
  // it DELIVERED. (The Oct 22 directives all "completed" header-only this
  // way.) A genuine sub-result body can still carry the delivery (the
  // CMO/CCO pattern), so subs are checked before failing the run.
  const bodyAfterHeader = responseText.replace(/^\s*\[from:\s*[^\]]+?(?:\u2192|->)[^\]]+?\]\s*/i, '').trim();
  const subHasBody = subResultsForEvidence.some(s => {
    const sr = (s && s.result && typeof s.result.response === 'string') ? s.result.response : '';
    return sr.replace(/^\s*\[from:\s*[^\]]+?(?:\u2192|->)[^\]]+?\]\s*/i, '').trim().length >= 20;
  });
  if (bodyAfterHeader.length < 20 && !subHasBody) {
    console.log(`[directivePoll] ${agentId} returned an empty/trivial response body (${bodyAfterHeader.length} chars after header) — REJECTED as empty_response, will retry`);
    updateAgentHealth(agentId, 'failed');
    await failWithNotice('empty_response', retryExtra);
    return processed;
  }

  // US-179: structured completed sub-work counts here too (see
  // assessVerifiableEvidence); M1.1 still holds — a bare sub taskId
  // or prose alone is never verifiable evidence.
  const evidenceAssessment = assessVerifiableEvidence({
    responseText,
    parentReceiptCount: countToolReceiptsSince(agentId, directiveSinceMs),
    subResults: subResultsForEvidence,
  });
  const hasVerifiableEvidence = evidenceAssessment.hasVerifiableEvidence;
  if (hasVerifiableEvidence) {
    console.log(`[directivePoll] ${agentId} evidence basis: ${evidenceAssessment.basis}`);
  }

  // ENFORCE EVIDENCE CONTRACT: Agents must return evidence of work done.
  // For action directives (publish, send, launch, create), text replies are
  // NOT sufficient — must show tool execution with IDs/links/counts.
  // (US-168: same classification as requiresActionEvidence — one source.)
  const requiresAction = requiresActionEvidence(text);

  let hasEvidence = hasVerifiableEvidence || !!effectiveResult?.taskId || hasEvidenceMarker(effectiveResult);

  // Sub-result task/evidence markers also count for non-action work. For
  // action directives, the enforcement below still requires verifiable
  // evidence (a checkable reference or a successful ledger receipt).
  if (!hasEvidence) {
    for (const sub of subResultsForEvidence) {
      if (sub.result && (sub.result.taskId || hasEvidenceMarker(sub.result))) {
        hasEvidence = true;
        break;
      }
    }
  }

  // For action directives, require tool execution evidence specifically
  if (requiresAction && !hasVerifiableEvidence) {
    console.log(`[directivePoll] ${agentId} action directive lacks verifiable evidence — NOT posting`);
    hasEvidence = false;
  }

  // POSTCONDITION GATE (#807 Phase 3, US-P3.1): when the directive itself
  // names deliverable artifacts (sandbox paths), the promised artifacts
  // must EXIST in the world before this can finalize — the evidence
  // proxies above (a URL in the text, any receipt) cannot substitute for
  // the named deliverable. Unmet → missing_artifacts failure carrying
  // the exact gap; the retry re-routes strategy (US-P3.3).
  try {
    const { derivePostconditions, verifyPostconditions, recordPostconditionOutcomes } = require('./directivePostconditions');
    const postconditions = derivePostconditions(text);
    if (postconditions.length) {
      const verification = verifyPostconditions(postconditions, { taskId: null });
      const { allSatisfied, failures } = verification;
      // #807 US-P3.5: every checked postcondition lands in the outcomes
      // ledger — the learner/healer score from this, not from reply text.
      recordPostconditionOutcomes(agentId, msgTs, verification.results);
      if (!allSatisfied) {
        console.log(`[directivePoll] ${agentId} postconditions unmet — NOT marked complete: ${failures.map(f => `${f.type}:${f.path}`).join(', ')}`);
        await failWithNotice('missing_artifacts', { ...retryExtra, postconditions, postconditionFailures: failures });
        return processed;
      }
      console.log(`[directivePoll] ${agentId} postconditions verified: ${postconditions.map(p => p.path).join(', ')}`);
    }
  } catch (e) {
    console.error(`[directivePoll] postcondition gate error (continuing with legacy gates): ${e.message}`);
  }

  if (!hasEvidence) {
    console.log(`[directivePoll] ${agentId} provided no evidence — directive NOT marked complete`);

    // ROOT-CAUSE FIX: Track retry counts. Infinite retry without evidence
    // spams the channel with "on it" messages. After 3 failures, dead-letter
    // the directive (advance watermark) and log for human review. Unresolved
    // directives go into the _pendingRetry queue (not the watermark) because
    // the scan-phase watermark may already have advanced past them.
    await failWithNotice('no_evidence_after_3_retries', retryExtra);
    return processed;
  }

  processed++;

  // REPLY GROUNDING (Phase 4, US-FW-041): the reply's action
  // claims are checked against the run's receipts before posting;
  // unbacked claims are corrected by one grounded regeneration or
  // replaced by the factual completion line. A grounding-internal
  // error must never eat a completed directive's reply — it logs
  // loudly and posts the original.
  let postText = result?.response;
  if (result?.response) {
    try {
      postText = await groundReplyText({ item, responseText, directiveSinceMs, subResults: result?.subResults });
    } catch (e) {
      console.error(`[directivePoll] ${agentId} reply grounding error (${e.message}) — posting the original reply`);
      postText = result.response;
    }
  }

  // US-FW-081 (US-161): when grounding reduced the reply to the
  // factual fallback line but the run carries specialist
  // sub-results, the final reply is ASSEMBLED from those
  // sub-results instead — one section per usable leg with receipts,
  // and every failed/missing/unusable leg named as an explicit gap.
  // (R-CEO-2 re-run 5: decomposition fired, the reply still landed
  // as the one-line fallback and the CMO gap was never reported.)
  // US-FW-082 (US-162): on EVERY path — success as well as the
  // grounding-fallback path — a completed run carrying specialist
  // sub-results posts the assembled team package as its final reply.
  if (typeof postText === 'string' && subResultsForEvidence.length) {
    try {
      const { resolveFinalReply, normalizeSubResult } = require('../utils/teamPackageAssembly');
      const normalizedSubs = subResultsForEvidence.map(normalizeSubResult).filter(Boolean);
      const expectedSteps = [];
      for (const s of normalizedSubs) {
        if (s.agentId && !expectedSteps.some(e => e.agentId === s.agentId)) {
          expectedSteps.push({ agentId: s.agentId, role: s.role || null });
        }
      }
      if (expectedSteps.length) {
        // US-FW-089 / US-169 wiring: supply the assembly with the run
        // ledger (already passed below), the directive's task text,
        // and read-back artifact content for legs whose fileWrite
        // receipt names a sandbox file — the assembly's echo-write
        // rule compares that content against the leg's task text.
        try {
          const fs = require('fs');
          const path = require('path');
          const os = require('os');
          const sandbox = path.join(os.homedir(), 'workspace', 'agent-sandbox');
          for (const s of normalizedSubs) {
            if (s.artifactContent) continue;
            const wr = (s.receipts || []).find(r => r && r.tool === 'fileWrite'
              && (r.ok === true || r.status === 'ok')
              && typeof r.argsSummary === 'string' && r.argsSummary.trim());
            if (!wr) continue;
            const rel = wr.argsSummary.trim().split(/\s+/)[0];
            if (!rel || path.isAbsolute(rel) || rel.includes('..')) continue;
            try {
              const full = path.join(sandbox, rel);
              if (full.startsWith(sandbox) && fs.existsSync(full)) {
                s.artifactContent = fs.readFileSync(full, 'utf8').slice(0, 20000);
              }
            } catch { /* read-back is best-effort; no content = no echo judgement */ }
          }
        } catch { /* wiring is best-effort; assembly falls back to prior rules */ }
        // US-FW-103 / US-183 wiring: supply the assembly-time
        // existence check for claimed artifact paths, rooted at the
        // same agent sandbox the read-back above uses. Best-effort:
        // any error means no existence judgement, never a crash.
        let artifactExists;
        try {
          const fs2 = require('fs');
          const path2 = require('path');
          const os2 = require('os');
          const sandboxRoot = path2.join(os2.homedir(), 'workspace', 'agent-sandbox');
          artifactExists = (rel) => {
            if (typeof rel !== 'string' || !rel || path2.isAbsolute(rel) || rel.includes('..')) return false;
            const full = path2.join(sandboxRoot, rel);
            return full.startsWith(sandboxRoot) && fs2.existsSync(full);
          };
        } catch { /* no checker = no existence judgement */ }
        const resolved = resolveFinalReply({
          replyText: postText,
          deliverable: 'team deliverable',
          expectedSteps,
          subResults: normalizedSubs,
          receipts: getRunReceipts(agentId, directiveSinceMs),
          taskText: text,
          artifactExists,
        });
        const chosen = chooseFinalPostText({ postText, resolved });
        if (chosen !== postText) {
          console.log(`[directivePoll] ${agentId} US-162: final reply is the assembled team package (included: ${resolved.includedAgentIds.join(', ')}; gaps: ${resolved.gaps.map(g => g.agentId).join(', ') || 'none'})`);
          postText = chosen;
        }
      }
    } catch (e) {
      console.error(`[directivePoll] ${agentId} US-162 package assembly failed (${e.message}) — posting the grounded reply`);
    }
  }

  // ROOT-CAUSE FIX: Poller posts the validated response.
  // Agents return content, poller validates, THEN posts.
  // This is the only place directive replies are posted.
  if (result?.response) {
    try {
      // ROOT-CAUSE FIX (Oct 6, 2026): ALWAYS post directive replies in the
      // directive's channel. The agent's primaryChannel (e.g. CCO's "content")
      // is for proactive posts, not directive replies. Using it here posted
      // to the wrong channel, where the thread_ts didn't exist.
      const channelId = channel;
      const postParams = {
        channel: channelId,
        text: sanitizePostText(postText),
        unfurl_links: false,
      };
      // Reply in thread if threadTs provided
      if (result.threadTs) {
        postParams.thread_ts = result.threadTs;
      }
      // Use the agent's identity for the post
      const { AGENTS } = require('../config');
      const agentCfg = AGENTS[agentId];
      if (agentCfg?.slackName) postParams.username = agentCfg.slackName;
      if (agentCfg?.icon) postParams.icon_emoji = agentCfg.icon;
      const postRes = await client.chat.postMessage(postParams);
      const postedTs = postRes && postRes.ts;

      // VERIFY (Oct 6, 2026): Read back the thread/channel and confirm the
      // post landed. Fail closed — do not mark complete on unverified posts.
      const landed = await verifyPostLanded(client, channelId, result.threadTs, postedTs);
      if (!landed) {
        console.error(`[directivePoll] ❌ Post verification FAILED for ${agentId} — ` +
          `posted ts ${postedTs || '(none)'} not found in ${result.threadTs ? 'thread' : 'channel'}. ` +
          `Directive NOT marked complete (will retry).`);
        updateAgentHealth(agentId, 'failed');
        // US-FW-040: the watermark never advanced, so a rescan owns
        // this directive's future — release the execution claim.
        releaseClaim(state, { channel, ts: m.ts });
        return processed;
      }
      console.log(`[directivePoll] ✅ Posted validated reply for ${agentId} in ${result.threadTs ? 'thread' : 'channel'} (verified ts ${postedTs})`);
      // US-FW-055/US-135 record-side wiring: a completed directive that
      // explicitly teaches a fact ("Remember: …" / "Remember for all
      // Bots: …") stores it now — own scope, or the shared user-facts
      // scope — so another Bot's next injection can contain it.
      // Fail-soft by design: memory never breaks a completed reply.
      const { recordExplicitTeachSafe } = require('../utils/memoryInjection');
      const teachResult = await recordExplicitTeachSafe({ agentId, text, source: `directive:${m.ts}` });
      if (teachResult.stored && teachResult.stored.length) {
        console.log(`[directivePoll] memory: recorded ${teachResult.stored.length} taught fact(s) from ${agentId}'s completed directive`);
      }
    } catch (postErr) {
      console.error(`[directivePoll] Failed to post validated reply:`, postErr.message);
      updateAgentHealth(agentId, 'failed');
      // US-FW-040: same rescan ownership as the verification failure.
      releaseClaim(state, { channel, ts: m.ts });
      return processed;
    }
  }

  if (msgTs > parseFloat(state[channel] || '0')) state[channel] = m.ts;
  // US-FW-040: success — the claim becomes the terminal completed
  // mark, so even an interrupted state commit from here can never
  // cause this directive to execute again (the sweep and the
  // drains both honor it).
  completeClaim(state, { channel, ts: m.ts });

  // HEALTH: Validated evidence posted = completed delivery
  updateAgentHealth(agentId, 'completed');

  // POST SUB-AGENT RESULTS (Oct 4, 2026 — poller is sole poster):
  // Sub-delegations return content via relay(). The poller validates
  // and posts each one. Sub-agents never post directly.
  if (result.subResults && Array.isArray(result.subResults)) {
    for (const sub of result.subResults) {
      if (!sub.result || !sub.result.response) continue;
      const subAgentId = sub.agentId;
      const subSyntax = findUnexecutedCallSyntax(sub.result.response);
      if (subSyntax) {
        console.log(`[directivePoll] ${subAgentId} sub-result returned ${subSyntax} without executing it — NOT posting`);
        updateAgentHealth(subAgentId, 'failed');
        continue;
      }
      // US-FW-081 (US-161): sub-results post as milestones THREADED
      // to the originating directive (never top-level), and an
      // unusable sub-result (empty / narration / schema text) builds
      // no milestone post at all. The posted ts is recorded in
      // state._subResultPosts so intake never claims a crew
      // sub-result as a new directive (the re-run 5 self-trigger).
      let milestone = null;
      try {
        const { buildSubResultPost } = require('../utils/teamPackageAssembly');
        milestone = buildSubResultPost({
          originChannel: channel, originTs: m.ts,
          subResult: { agentId: subAgentId, result: sub.result },
        });
      } catch (e) {
        console.error(`[directivePoll] ${subAgentId} US-161 milestone build failed (${e.message}) — NOT posting`);
        continue;
      }
      if (!milestone) {
        console.log(`[directivePoll] ${subAgentId} sub-result is not usable (empty/narration) — no milestone post (US-161)`);
        continue;
      }
      try {
        const subPostParams = {
          channel: milestone.channel,
          text: sanitizePostText(milestone.text),
          unfurl_links: false,
          thread_ts: milestone.threadTs,
        };
        const subPostRes = await client.chat.postMessage(subPostParams);
        if (subPostRes && subPostRes.ts) {
          if (!Array.isArray(state._subResultPosts)) state._subResultPosts = [];
          state._subResultPosts.push(subPostRes.ts);
          if (state._subResultPosts.length > 500) state._subResultPosts = state._subResultPosts.slice(-500);
          // The caller's regular state save persists this record;
          // the in-memory copy already guards this process.
        }
        console.log(`[directivePoll] ✅ Posted sub-agent reply for ${subAgentId}`);
        // HEALTH (Oct 6, 2026 — root-cause fix): sub-delegations via relay()
        // are real routed work. Count them as received so completed can never
        // exceed received (was: cfo/cro/facebook showed completed > received,
        // breaking the delivery-rate metric the self-healer checks).
        updateAgentHealth(subAgentId, 'received');
        updateAgentHealth(subAgentId, 'completed');
      } catch (subErr) {
        console.error(`[directivePoll] Failed to post sub-agent reply for ${subAgentId}:`, subErr.message);
        updateAgentHealth(subAgentId, 'failed');
      }
    }
  }

  // AUTO-LINK (Oct 4, 2026 — CEO fix): Every directive automatically
  // updates the agent's Vikunja task with the directive and response.
  // This unifies Slack and Vikunja — staleness becomes impossible
  // because the directive IS the task update.
  await linkDirectiveToTask(agentId, text, postText || result?.evidence).catch(e =>
    console.error(`[directivePoll] Auto-link failed for ${agentId}:`, e.message));
  // Queue for verification: the outcome will be checked by directiveVerify.js
  // against EXTERNAL systems (not just Slack text). This ensures "on it"
  // replies aren't mistaken for completed work. US-FW-041: the
  // queued response is the GROUNDED text that was actually posted,
  // not the agent's pre-grounding draft.
  queueForVerification(text, agentId, (result && postText != null) ? { ...result, response: postText } : result);
  // Suggest collaboration: if this directive overlaps with another agent's work,
  // connect them directly so they work like a real team.
  await suggestCollaboration(text, agentId).catch(e =>
    console.error(`[directivePoll] collaboration suggestion failed:`, e.message));

  return processed;
}

// ─── Phase F: the engine-side finalize loop ──────────────────────────
//
// The intake record IS the finalized-or-not ledger: a record is
// consumable when its status is 'completed' or 'failed' and it has no
// finalizedAt stamp. Consuming runs the record through the shared
// finalizeDelegation above (completed → its stored result; failed →
// null, which engages the same retry machinery a poller-side failure
// hits) and stamps finalizedAt ONLY after finalize returns — a finalize
// that throws leaves the record consumable for the next cycle.
// ─── Visible replies (Oct 21, 2026 — CEO mechanism repair) ───────────
//
// finalizeDelegation posts a reply only when the result carries a
// top-level `response` (the poller's inline shape). A record settled by
// the directive-work Hatchet workflow instead carries the workflow
// output — { [DIRECTIVE_WORK_TASK]: { completed, response, ... } } —
// so the agent's response never reached Slack: it existed only inside
// the intake record while the channel showed a team that never answers.
// This posts that response as a threaded reply under the original
// directive message, with the same author identity the finalize path
// uses (the agent's slackName/icon plus the preserved [from: X → Y]
// header in the text) and the same read-back verification.
//
// The evidence gate still decides completion bookkeeping inside
// finalizeDelegation, untouched. This mirror deliberately does NOT
// re-apply that gate — a reply reporting a tool gap or missing
// evidence is exactly what needs to be visible — but it DOES apply the
// finalize path's two content-safety rejections (unexecuted tool
// markup, #758; garbled output) so junk never becomes visible either.
//
// Double-post discipline: the intake record is the ledger. A record
// whose reply already landed carries replyPostedAt/replyPostedTs and
// is skipped; the marker is written in its OWN intake.update the
// moment the post verifies — before the caller's finalizedAt update —
// so a crash between the two writes can never re-post on the next
// consume pass. A record with a top-level response is skipped too:
// finalizeDelegation owns posting for that shape.
const VISIBLE_REPLY_MAX_CHARS = 4000;
async function postVisibleDirectiveReply({ intake, client, rec } = {}) {
  try {
    if (!rec || rec.replyPostedAt) return false;
    const result = rec.result;
    if (!result || typeof result !== 'object') return false;
    if (typeof result.response === 'string' && result.response) return false;
    let taskName = 'execute-directive';
    try { taskName = require('./directiveWorkflow').DIRECTIVE_WORK_TASK || taskName; } catch { /* keep the literal */ }
    const step = result[taskName];
    const response = step && typeof step.response === 'string' ? step.response : '';
    if (!response) return false;

    const { findUnexecutedCallSyntax } = require('../utils/anthropic');
    if (findUnexecutedCallSyntax(response)) {
      console.log(`[directiveFinalize] visible reply for ${rec.key} (${rec.agentId}) withheld — response contains unexecuted tool markup`);
      return false;
    }
    const { isGarbledOutput } = require('../utils/delegation');
    if (isGarbledOutput(response)) {
      console.log(`[directiveFinalize] visible reply for ${rec.key} (${rec.agentId}) withheld — response failed the garble check`);
      return false;
    }

    // CEO BUILD (Oct 22, 2026): never post a header-only reply (audit F2) —
    // an empty body in the thread reads as the team answering with silence.
    const visibleBody = response.replace(/^\s*\[from:\s*[^\]]+?(?:\u2192|->)[^\]]+?\]\s*/i, '').trim();
    if (visibleBody.length < 20) {
      console.log(`[directiveFinalize] visible reply for ${rec.key} (${rec.agentId}) withheld — response body is empty/trivial (${visibleBody.length} chars)`);
      return false;
    }

    let text = sanitizePostText(response);
    if (text.length > VISIBLE_REPLY_MAX_CHARS) {
      text = `${text.slice(0, VISIBLE_REPLY_MAX_CHARS)}\n…[truncated — the full response is in the directive intake record ${rec.key}]`;
    }
    const postParams = {
      channel: rec.channel,
      text,
      thread_ts: rec.ts,
      unfurl_links: false,
    };
    const { AGENTS } = require('../config');
    const agentCfg = AGENTS[rec.agentId];
    if (agentCfg?.slackName) postParams.username = agentCfg.slackName;
    if (agentCfg?.icon) postParams.icon_emoji = agentCfg.icon;
    const postRes = await client.chat.postMessage(postParams);
    const postedTs = postRes && postRes.ts;
    const landed = await verifyPostLanded(client, rec.channel, rec.ts, postedTs);
    if (!landed) {
      console.error(`[directiveFinalize] ❌ visible reply for ${rec.key} (${rec.agentId}): posted ts ${postedTs || '(none)'} did not verify in thread ${rec.ts} — replyPostedAt NOT stamped`);
      return false;
    }
    await intake.update(rec.key, {
      replyPostedAt: new Date().toISOString(),
      replyPostedTs: postedTs,
    });
    console.log(`[directiveFinalize] ✅ Posted visible threaded reply for ${rec.agentId} under directive ${rec.key} (verified ts ${postedTs})`);
    return true;
  } catch (e) {
    console.error(`[directiveFinalize] visible reply failed for ${rec && rec.key}:`, e.message);
    return false;
  }
}

// ─── Visible failure notice (Nov 2, 2026) ────────────────────────────
//
// The mirror of postVisibleDirectiveReply for FAILED records. Before
// this, a directive whose run failed settled and finalized without a
// word in its thread — the channel showed a team that never answers
// AND never explains. This posts one short notice into the directive's
// thread: the failure class, the step's own evidence line, and what
// happens next (the finalize loop above has already engaged the retry
// machinery). Same double-post discipline as the reply mirror: the
// failurePostedAt marker is written in its OWN intake.update the
// moment the post verifies, before the caller's finalizedAt update.
async function postVisibleDirectiveFailure({ intake, client, rec } = {}) {
  try {
    if (!rec || rec.failurePostedAt) return false;
    if (!rec.channel || !rec.ts) return false;
    let taskName = 'execute-directive';
    try { taskName = require('./directiveWorkflow').DIRECTIVE_WORK_TASK || taskName; } catch { /* keep the literal */ }
    const step = (rec.result && typeof rec.result === 'object') ? rec.result[taskName] : null;
    const errorClass = (step && typeof step.errorClass === 'string' && step.errorClass) || null;
    const evidence = (step && typeof step.evidence === 'string' && step.evidence)
      || (typeof rec.error === 'string' && rec.error)
      || 'the run produced no deliverable';
    const headline = errorClass
      ? `\u26a0\ufe0f Directive run failed (${errorClass}) \u2014 no deliverable was produced.`
      : '\u26a0\ufe0f Directive run failed \u2014 no deliverable was produced.';
    const text = sanitizePostText(`${headline}\n${evidence}\nThis failure has been queued for automatic retry; if it keeps failing it dead-letters and files a ticket.`);
    const postParams = {
      channel: rec.channel,
      text,
      thread_ts: rec.ts,
      unfurl_links: false,
    };
    const { AGENTS } = require('../config');
    const agentCfg = AGENTS[rec.agentId];
    if (agentCfg?.slackName) postParams.username = agentCfg.slackName;
    if (agentCfg?.icon) postParams.icon_emoji = agentCfg.icon;
    const postRes = await client.chat.postMessage(postParams);
    const postedTs = postRes && postRes.ts;
    const landed = await verifyPostLanded(client, rec.channel, rec.ts, postedTs);
    if (!landed) {
      console.error(`[directiveFinalize] \u274c failure notice for ${rec.key} (${rec.agentId}): posted ts ${postedTs || '(none)'} did not verify in thread ${rec.ts} \u2014 failurePostedAt NOT stamped`);
      return false;
    }
    await intake.update(rec.key, {
      failurePostedAt: new Date().toISOString(),
      failurePostedTs: postedTs,
    });
    console.log(`[directiveFinalize] \u26a0\ufe0f Posted visible failure notice for ${rec.agentId} under directive ${rec.key} (verified ts ${postedTs})`);
    return true;
  } catch (e) {
    console.error(`[directiveFinalize] failure notice failed for ${rec && rec.key}:`, e.message);
    return false;
  }
}

function itemFromRecord(rec) {
  return {
    channel: rec.channel,
    m: { ts: rec.ts },
    text: rec.text,
    msgTs: rec.msgTs,
    agentId: rec.agentId,
    requeues: rec.requeues || 0,
  };
}

async function consumeSettledIntakeRecords({ intake, state, client } = {}) {
  if (!intake || !state || !client) {
    throw new Error('consumeSettledIntakeRecords requires { intake, state, client }');
  }
  // CEO BUILD 9: file any parked-directive tickets queued by earlier
  // failures before processing new settlements.
  try { await drainParkTickets(state); } catch { /* ticketing never blocks finalize */ }
  const out = { consumed: 0, directives: 0, roadblocks: 0 };
  const settled = [
    ...(await intake.list('completed')),
    ...(await intake.list('failed')),
  ];
  for (const rec of settled) {
    if (!rec || rec.finalizedAt) continue;
    if (rec.kind === 'roadblock') {
      // Fire-and-forget, mirroring the poller's roadblock branch: the
      // routing already happened inside the workflow step; there is no
      // reply to validate or post and no retry bookkeeping.
      await intake.update(rec.key, { finalizedAt: new Date().toISOString(), finalizedBy: 'consume-loop' });
      out.consumed++;
      out.roadblocks++;
      continue;
    }
    const item = itemFromRecord(rec);
    const result = rec.status === 'completed' ? (rec.result === undefined ? null : rec.result) : null;
    await finalizeDelegation(client, state, item, result);
    // VISIBLE REPLY (Oct 21, 2026 — CEO mechanism repair): mirror a
    // completed workflow run's response into the directive's Slack
    // thread. finalizeDelegation above cannot post it — a workflow
    // result has no top-level response — so without this the agent's
    // answer existed only inside this intake record. Runs after
    // finalize; the helper is best-effort and the record still
    // finalizes if Slack posting fails.
    if (rec.status === 'completed') {
      await postVisibleDirectiveReply({ intake, client, rec });
    }
    // VISIBLE FAILURE NOTICE (Nov 2, 2026): a failed record finalizes
    // as FAILED above (retry machinery engaged by finalizeDelegation);
    // mirror the failure into the directive's thread the same way a
    // completion mirrors its response, so a dead run is never silent.
    if (rec.status === 'failed') {
      await postVisibleDirectiveFailure({ intake, client, rec });
    }
    await intake.update(rec.key, { finalizedAt: new Date().toISOString(), finalizedBy: 'consume-loop' });
    out.consumed++;
    out.directives++;
  }
  return out;
}

// Fallback adoption (Phase F): when the engine dies, intake records it
// claimed can never settle — their runs died with the process (the
// dispatch loop's own stale-recovery covers an engine RESTART; this
// covers the poller finding the engine still down). Records in a
// pre-settlement state older than staleMs are force-settled as failed
// so consumeSettledIntakeRecords routes them into the retry machinery
// (retry → requeue → eventual dead-letter; nothing strands). Fresh
// records are left alone: the engine may merely be restarting.
const DEFAULT_ADOPT_STALE_MS = 10 * 60 * 1000;
async function adoptOrphanedIntakeRecords({ intake, staleMs = DEFAULT_ADOPT_STALE_MS, now = Date.now() } = {}) {
  if (!intake) throw new Error('adoptOrphanedIntakeRecords requires { intake }');
  let forceFailed = 0;
  for (const status of ['registered', 'dispatching', 'dispatched']) {
    const records = await intake.list(status);
    for (const rec of records) {
      const claimedAt = Date.parse(rec.dispatchClaimedAt || rec.dispatchedAt || rec.registeredAt || '') || 0;
      if (!claimedAt || now - claimedAt <= staleMs) continue;
      await intake.update(rec.key, {
        status: 'failed',
        error: 'adopted by fallback poller: engine stale, run presumed dead',
        adoptedByFallback: true,
      });
      forceFailed++;
      console.log(`[directiveFinalize] adopted orphaned intake record ${rec.key} (was ${status})`);
    }
  }
  return { forceFailed };
}

// CEO BUILD 9 — park ticketing. Every dead-lettered directive queued a
// parkTicket on its entry; this drain files ONE Vikunja ticket per
// parked directive, addressed to ExecPM's queue (unassigned in project
// 2 resolves to execPM), carrying the failure history: reason, observed
// postcondition gaps, receipt summary, the salvaged partial work and
// the original text. Idempotent: an entry is filed exactly once.
async function drainParkTickets(state, createTaskFn) {
  const entries = (state && state._deadLetter) || [];
  let filed = 0;
  for (const e of entries) {
    if (!e || !e.parkTicket || e.parkTicket.status !== 'queued') continue;
    try {
      const create = createTaskFn || require('../utils/vikunja').createTask;
      const title = `[BLOCKED] ${e.agentId || 'unknown'} directive failed 3x (${e.reason || 'unknown'}) \u2014 ${(e.text || '').slice(0, 80)}`;
      const lines = [
        `A directive to ${e.agentId || 'unknown'} failed 3 times and was parked by the engine.`,
        `Channel/ts: ${e.channel}:${e.ts}`,
        `Failed at: ${e.failedAt || 'unknown'} \u2014 final reason: ${e.reason || 'unknown'}`,
      ];
      if (Array.isArray(e.postconditionFailures) && e.postconditionFailures.length) {
        lines.push(`Unmet postconditions: ${e.postconditionFailures.map(f => `${f.type}:${f.path || f.url || ''}`).join('; ')}`);
      }
      if (e.receiptSummary) lines.push(`Receipts from the failed runs: ${e.receiptSummary}`);
      if (e.salvage) lines.push(`\nSalvaged partial work from the last run:\n${e.salvage.slice(0, 1000)}`);
      lines.push(`\nOriginal directive:\n${(e.fullText || e.text || '').slice(0, 1500)}`);
      lines.push('\nOwner action (ExecPM): re-scope it, reassign it, or close this ticket with the reason it should stay parked.');
      const task = await create('execPM', 2, { title, description: lines.join('\n') });
      e.parkTicket = { status: 'filed', taskId: task && task.id, filedAt: new Date().toISOString() };
      filed++;
    } catch (err) {
      e.parkTicket = { status: 'error', error: String((err && err.message) || err).slice(0, 200), at: new Date().toISOString() };
    }
  }
  if (filed) console.log(`[directiveFinalize] BUILD 9: filed ${filed} park ticket(s) for dead-lettered directives`);
  return filed;
}

module.exports = {
  init,
  knownAgentIds,
  verifyPostLanded,
  queueForVerification,
  updateAgentHealth,
  linkDirectiveToTask,
  buildReceiptSummary,
  queueRetry,
  dropPendingRetry,
  drainPendingRetry,
  drainDeadLetterRequeues,
  recordRetryFailure,
  drainParkTickets,
  hasVerifiableEvidenceIn,
  assessVerifiableEvidence,
  countToolReceiptsSince,
  hasEvidenceMarker,
  requiresActionEvidence,
  sanitizePostText,
  finalizeDelegation,
  groundReplyText,
  chooseFinalPostText,
  postVisibleDirectiveReply,
  postVisibleDirectiveFailure,
  itemFromRecord,
  consumeSettledIntakeRecords,
  adoptOrphanedIntakeRecords,
  MAX_PENDING_RETRY,
  REQUEUE_COOLDOWN_MS,
  MAX_REQUEUES,
  MAX_DIRECTIVE_ATTEMPTS,
  postDeadLetterNotice,
  DEFAULT_ADOPT_STALE_MS,
};
