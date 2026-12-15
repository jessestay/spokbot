// engine/directiveScan.js — Phase F (Vikunja #789, US-F1): the
// engine-side directive scanner + the intake cycle it drives.
//
// The scanner applies the SAME per-message decisions as the poller's
// scan phase in engine/directivePoll.js (which stays frozen as the
// fallback path): roadblocks, delegation-header parsing (both arrow
// dialects), routability, the received-once dedupe, and the
// artifact-validation dead-letter. The difference is the sink: instead
// of queueing messages for in-process execution, each accepted
// directive is REGISTERED in the durable intake
// (engine/directiveIntake.js) — the Phase B dispatch loop then runs it
// as a directive-work Hatchet workflow, and the finalize loop consumes
// its settlement through the shared finalize machinery
// (engine/directiveFinalize.js).
//
// Watermark rule (the zero-missed invariant): the channel watermark
// advances to a message ONLY after that message has been durably
// handled — registered, dead-lettered, recorded as a roadblock, or
// classified as not-a-directive. If registration throws, the scan
// STOPS at that message: the watermark stays behind it and the next
// cycle retries it. The watermark can never pass an unregistered
// directive.
//
// Zero-missed audit: each scan also inspects the fetched window BELOW
// the watermark. A routable directive there that is in none of the
// handled ledgers (received list, intake, retry queue, dead-letter) is
// reported to the retirement tracker as missed — the check US-F1.3's
// "verified against the poller's own watermark method" asks for.
//
// runIntakeCycle is the Hatchet-cron-driven cycle (registered by
// engine/directiveTriggers.js). Its stage order is the starvation fix:
//   1. SCAN      — new directives register first, always.
//   2. DRAIN     — retry queue + due dead-letter requeues register.
//   3. CONSUME   — settled records finalize via the shared machinery.
// A cycle that dies mid-way loses nothing: registrations are durable
// the moment they land, queue entries that failed to register are
// re-queued, and state is saved after every stage.
'use strict';

const fs = require('fs');
const path = require('path');
const { DELEGATION_TARGETS } = require('../config');
const { updateAgentHealth } = require('./directiveFinalize');
const { directiveRunId } = require('./directiveWorkflow');
const {
  classifyNaturalMessage,
  routeNaturalMessage,
  buildNaturalIntakeRecord,
  naturalDeadLetter,
} = require('../utils/naturalLanguageIntake');
const {
  discoverDMChannels,
  mergeScanChannels,
  isDMChannelId,
} = require('../utils/dmIntake');

// US-FW-050 (US-130): default agent per scanned channel for natural-
// language intake. #management triages through execPM (operations),
// #marketing through the CMO, #research through the CRO. Channels not
// listed fall back to execPM triage inside routeNaturalMessage.
const DEFAULT_CHANNEL_DEFAULTS = {
  'C0ASH4TF604': 'execPM', // #management
  'C0ASDH1HC1Y': 'cmo', // #marketing
  'C0ASH4ZHGQL': 'cro', // #research
};

const DEFAULT_CHANNELS = [
  'C0ASH4TF604', // #management
  'C0ASDH1HC1Y', // #marketing
  'C0ASH4ZHGQL', // #research — Gate 1 Fix 1 (mini-soak 2026-11-21 orders #2/#6):
                 // CRO directives posted in #research were never scanned.
                 // ID matches config.js CHANNEL_IDS.research; the staging
                 // retarget script rewrites it to the staging-research ID.
];
const DEFAULT_AGENT_IDS = ['execPM', 'cmo', 'cco', 'cfo', 'cro', 'cto', 'cuxo', 'jobcoach', 'lawyer', 'facebook', 'hr'];
const ROADBLOCKS_PATH = path.join(__dirname, '.roadblocks.json');

// Delegation header parser: accepts BOTH the Unicode arrow and the ASCII
// arrow in "[from: X <arrow> Y]". The ASCII form silently failed to route
// until Oct 15, 2026 — directives posted with '->' were scanned, marked
// seen, and dropped with zero log lines; the failure only surfaced by
// comparing the poll watermark against the received-directives ledger.
// (Moved here from directivePoll.js in Phase F so the poller's fallback
// scan and the engine scan share ONE parser — the drift between two
// parsers is exactly what hid that failure. directivePoll re-exports it.)
function parseDelegationHeader(text) {
  const m = String(text || '').match(/\[from:\s*(.+?)\s*(?:\u2192|->)\s*(.+?)\]/i);
  if (!m) return null;
  return { from: m[1].trim(), to: m[2].trim() };
}

function resolveAgentId(toNameRaw, agentIds) {
  const toName = String(toNameRaw || '').toLowerCase().replace(/[\s-]+/g, '');
  const agentId = DELEGATION_TARGETS[toName];
  if (!agentId || !agentIds.includes(agentId)) return null;
  return agentId;
}

function createDirectiveScanner({
  client,
  intake,
  channels = DEFAULT_CHANNELS,
  agentIds = DEFAULT_AGENT_IDS,
  retirement = null,
  roadblocksPath = ROADBLOCKS_PATH,
  historyLimit = 30,
  channelDefaults = DEFAULT_CHANNEL_DEFAULTS,
  botUserId = null,
} = {}) {
  if (!client || !intake) throw new Error('createDirectiveScanner requires { client, intake }');

  function recordRoadblock(entry) {
    let roadblocks = [];
    try { roadblocks = JSON.parse(fs.readFileSync(roadblocksPath, 'utf8')); } catch {}
    if (!Array.isArray(roadblocks)) roadblocks = [];
    roadblocks.push(entry);
    if (roadblocks.length > 50) roadblocks = roadblocks.slice(-50);
    fs.writeFileSync(roadblocksPath, JSON.stringify(roadblocks, null, 2));
  }

  function isHandledBelow(state, channel, ts) {
    const key = `${channel}:${ts}`;
    if (Array.isArray(state._receivedDirectives) && state._receivedDirectives.includes(key)) return true;
    if (Array.isArray(state._pendingRetry) && state._pendingRetry.some(e => e.channel === channel && e.ts === ts)) return true;
    if (Array.isArray(state._deadLetter) && state._deadLetter.some(e => e.channel === channel && e.ts === ts)) return true;
    return false;
  }

  // The zero-missed audit over the already-watermarked window.
  async function auditWindow(state, channel, msgs, watermark) {
    if (!retirement || typeof retirement.recordMissedDirective !== 'function') return 0;
    let missed = 0;
    for (const m of msgs) {
      if (parseFloat(m.ts) > parseFloat(watermark)) continue;
      const dm = parseDelegationHeader(m.text || '');
      if (!dm) continue;
      if (!resolveAgentId(dm.to, agentIds)) continue;
      if (isHandledBelow(state, channel, m.ts)) continue;
      if (await intake.get(`${channel}:${m.ts}`)) continue;
      retirement.recordMissedDirective({ channel, ts: m.ts });
      missed++;
      console.error(`[directiveScan] MISSED directive detected below watermark: ${channel}:${m.ts}`);
    }
    return missed;
  }

  async function scanChannel(state, channel) {
    const summary = { channel, scanned: 0, registered: 0, roadblocks: 0, deadLettered: 0, missed: 0, error: null };
    const lastTs = state[channel] || '0';
    let history;
    try {
      history = await client.conversations.history({ channel, limit: historyLimit });
    } catch (e) {
      console.error(`[directiveScan] history failed for ${channel}:`, e.message);
      summary.error = e.message;
      return summary;
    }
    const msgs = (history.messages || []).slice().sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts));

    summary.missed = await auditWindow(state, channel, msgs, lastTs);

    let advancedTo = lastTs;
    const advance = (ts) => { if (parseFloat(ts) > parseFloat(advancedTo)) advancedTo = ts; };

    for (const m of msgs) {
      if (parseFloat(m.ts) <= parseFloat(lastTs)) continue;
      summary.scanned++;
      const text = m.text || '';
      const msgTs = parseFloat(m.ts);

      // US-FW-067 (US-147): in a DM channel the crew's own output is
      // TOP-LEVEL by nature (DM notifications to the user), not a
      // threaded reply as in channels — so bot authorship alone
      // means never intaken there (routeDMMessage's bot_authored
      // rule at the path level). Found live 2026-11-30: the first
      // DM-discovery cycle registered the crew's own "Heads up"
      // DM notifications as natural human intake. The watermark
      // still advances — the message is handled, as crew output.
      if (isDMChannelId(channel) && (Boolean(m.bot_id) || m.subtype === 'bot_message')) {
        advance(m.ts);
        continue;
      }

      // ROADBLOCKS (same rule as the poller): recorded for CEO review
      // and routed to execPM — here as a roadblock-kind intake record,
      // executed by the workflow path and consumed fire-and-forget.
      const rb = text.match(/\[ROADBLOCK:\s*(.+?)\]\s*(.+)/is);
      if (rb) {
        const agentName = rb[1].trim();
        const need = rb[2].trim().slice(0, 500);
        console.log(`[directiveScan] 🚧 ROADBLOCK from ${agentName}: ${need.slice(0, 100)}`);
        recordRoadblock({
          timestamp: new Date().toISOString(),
          agent: agentName,
          need,
          channel,
          msgTs: m.ts,
          status: 'open',
          routedTo: 'execPM',
          via: 'engine-scan',
        });
        try {
          await intake.register({
            channel, ts: m.ts, msgTs, agentId: 'execPM',
            text: `[from: ${agentName} → Exec PM] CAPABILITY REQUEST: ${need}`,
            checkpointRunId: directiveRunId(channel, m.ts),
            kind: 'roadblock',
          });
        } catch (e) {
          console.error(`[directiveScan] roadblock registration failed for ${channel}:${m.ts} — scan stops here, will retry:`, e.message);
          break;
        }
        summary.roadblocks++;
        advance(m.ts);
        continue;
      }

      const dm = parseDelegationHeader(text);
      if (!dm) {
        // LOUD near-miss (Oct 15, 2026; hardened Oct 21, 2026): a message
        // that LOOKS like a directive — it opens with "[DIRECTIVE" or
        // "[from:" — but does not parse must never vanish silently. Log
        // it at ERROR level with the ts and the reason, and record it in
        // the dead-letter ledger with reason 'unparseable_header' so the
        // failure is durable and countable, not just a log line. The
        // entry deliberately carries NO fullText and NO requeueAt: the
        // dead-letter requeue drain only resurrects entries that have
        // both (plus a resolvable agent), so an unparseable message can
        // never be re-registered as a directive — it stays recorded for
        // human review, exactly like the artifact-gate entries below.
        if (/^\s*\[(?:directive\b|from:)/i.test(text)) {
          console.error(`[directiveScan] ⚠ UNPARSEABLE DIRECTIVE HEADER ${channel}:${m.ts} reason=unparseable_header — message looks like a directive but does not parse (check header/arrow format): "${text.slice(0, 100)}"`);
          if (!Array.isArray(state._deadLetter)) state._deadLetter = [];
          if (!state._deadLetter.some(e => e.channel === channel && e.ts === m.ts)) {
            state._deadLetter.push({
              channel, ts: m.ts, agentId: null,
              text: text.slice(0, 200),
              failedAt: new Date().toISOString(),
              reason: 'unparseable_header',
            });
            summary.deadLettered++;
          }
          advance(m.ts);
          continue;
        }
        // US-FW-050 (US-130) natural-language intake: a plain human
        // message is registered as durable intake work instead of
        // being skipped silently (Gate 3 finding PF-3). The crew's
        // own output is ignored — crew output is always a THREADED
        // bot reply (acks, validated replies, notices), so a threaded
        // bot message is never routed; a top-level message is a
        // human post (in staging the persona campaign posts its
        // simulated-human messages top-level via the bot token).
        // Empty messages are ignored. An unresolvable route leaves a
        // durable 'natural_unroutable' dead-letter trace, never silence.
        // US-FW-081 (US-161): same self-trigger guard as the poller —
        // a crew-authored sub-result message (recorded sub-result ts
        // in the shared poll state, or a username matching a crew
        // agent's Slack name) is never registered as new intake.
        try {
          const { shouldClaimAsDirective } = require('../utils/teamPackageAssembly');
          const { AGENTS } = require('../config');
          const authorAgentId = m.username
            ? (Object.keys(AGENTS || {}).find(id => AGENTS[id] && AGENTS[id].slackName === m.username) || null)
            : null;
          if (!shouldClaimAsDirective(
            { ts: m.ts, authorAgentId, text },
            { knownSubResultTs: Array.isArray(state._subResultPosts) ? state._subResultPosts : [] },
          )) {
            console.log(`[directiveScan] US-161: crew sub-result ${channel}:${m.ts} not registered as intake (self-trigger guard)`);
            advance(m.ts);
            continue;
          }
        } catch (e) { /* guard unavailable: intake proceeds as before */ }
        const isBotAuthored = (Boolean(m.bot_id) || m.subtype === 'bot_message')
          && Boolean(m.thread_ts) && m.thread_ts !== m.ts;
        const cls = isBotAuthored
          ? 'bot'
          : classifyNaturalMessage({ text, user: m.user, botUserId });
        if (cls === 'natural') {
          const agentId = routeNaturalMessage({ channel, channelDefaults });
          if (!agentId) {
            if (!Array.isArray(state._deadLetter)) state._deadLetter = [];
            if (!state._deadLetter.some(e => e.channel === channel && e.ts === m.ts)) {
              state._deadLetter.push(naturalDeadLetter({ channel, ts: m.ts, text }));
              summary.deadLettered++;
            }
            advance(m.ts);
            continue;
          }
          const record = buildNaturalIntakeRecord({ channel, ts: m.ts, text, agentId });
          try {
            await intake.register({
              ...record,
              msgTs,
              checkpointRunId: directiveRunId(channel, m.ts),
              requeues: 0,
            });
          } catch (e) {
            console.error(`[directiveScan] natural registration failed for ${channel}:${m.ts} — scan stops here, will retry:`, e.message);
            break;
          }
          summary.registered++;
          advance(m.ts);
          continue;
        }
        advance(m.ts);
        continue;
      }
      const agentId = resolveAgentId(dm.to, agentIds);
      if (!agentId) {
        // Gate 1 Fix 2 (mini-soak 2026-11-21): an unroutable directive
        // must never vanish with only a log line — that zero-trace skip
        // is how "[from: CEO → COO]" orders disappeared before COO was
        // mapped to execPM. Record it in the dead-letter ledger with
        // reason 'unknown_target' (same durable-trace rule as
        // 'unparseable_header' above: NO requeueAt and NO fullText, so
        // the dead-letter drain can never resurrect it as a directive;
        // it stays recorded for human review). The watermark still
        // advances — the trace, not a rescan loop, is the record.
        console.error(`[directiveScan] ⚠ UNKNOWN TARGET ${channel}:${m.ts} reason=unknown_target target="${dm.to}" (from ${dm.from}) — no agent in the roster resolves to this name; dead-lettering for human review`);
        if (!Array.isArray(state._deadLetter)) state._deadLetter = [];
        if (!state._deadLetter.some(e => e.channel === channel && e.ts === m.ts)) {
          state._deadLetter.push({
            channel, ts: m.ts, agentId: null,
            target: dm.to,
            text: text.slice(0, 200),
            failedAt: new Date().toISOString(),
            reason: 'unknown_target',
          });
          summary.deadLettered++;
        }
        advance(m.ts);
        continue;
      }

      // 'received' counted ONCE per unique directive (same dedupe the
      // poller keeps) — the scan may revisit a message after a
      // registration failure or a state repair.
      const directiveKey = `${channel}:${m.ts}`;
      if (!Array.isArray(state._receivedDirectives)) state._receivedDirectives = [];
      if (!state._receivedDirectives.includes(directiveKey)) {
        updateAgentHealth(agentId, 'received');
        state._receivedDirectives.push(directiveKey);
        if (state._receivedDirectives.length > 500) {
          state._receivedDirectives = state._receivedDirectives.slice(-500);
        }
      }

      // ARTIFACT VALIDATION (same rule as the poller): a directive that
      // asks to review specific artifacts but provides no URLs or paths
      // is unactionable — dead-letter it at scan instead of burning
      // retries.
      const artifactKeywords = /\b(pdfs?|documents?|templates?|files?|spreadsheets?|images?|videos?|designs?|mockups?|wireframes?)\b/i;
      const reviewKeywords = /\b(review|analyze|check|verify|audit|inspect|examine|look at)\b/i;
      const hasUrl = /https?:\/\/[^\s]+/i.test(text);
      const hasPath = /(?:\/[\w.-]+)+\.\w+/.test(text) || /\b[\w-]+\.(pdf|docx?|xlsx?|png|jpe?g)\b/i.test(text);
      if (artifactKeywords.test(text) && reviewKeywords.test(text) && !hasUrl && !hasPath) {
        console.error(`[directiveScan] ⚠ DEAD-LETTER ${channel}:${m.ts} (${agentId}) reason=missing_artifacts — directive references artifacts but provides no URLs/paths; dead-lettering as unactionable`);
        if (!Array.isArray(state._deadLetter)) state._deadLetter = [];
        state._deadLetter.push({
          channel, ts: m.ts, agentId,
          text: text.slice(0, 200),
          failedAt: new Date().toISOString(),
          reason: 'missing_artifacts',
        });
        updateAgentHealth(agentId, 'failed');
        advance(m.ts);
        summary.deadLettered++;
        continue;
      }

      // The durable handoff. If this throws, the scan stops: the
      // watermark must never advance past an unregistered directive.
      try {
        await intake.register({
          channel, ts: m.ts, msgTs, agentId, text,
          checkpointRunId: directiveRunId(channel, m.ts),
          kind: 'directive',
          requeues: 0,
        });
      } catch (e) {
        console.error(`[directiveScan] registration failed for ${directiveKey} — scan stops here, will retry next cycle:`, e.message);
        break;
      }
      summary.registered++;
      advance(m.ts);
    }

    if (parseFloat(advancedTo) > parseFloat(state[channel] || '0')) {
      state[channel] = advancedTo;
    }
    return summary;
  }

  async function scanAll(state) {
    const out = { channels: [], registered: 0, roadblocks: 0, deadLettered: 0, missed: 0 };
    // US-FW-067 (US-147): DM intake — discover the DM conversations
    // that exist and scan them alongside the configured channels.
    // Discovery failure is a value, never a throw: the configured
    // channels are scanned exactly as before (Gate 1 coverage
    // cannot regress). Per-message routing inside a DM channel
    // rides the same paths as channel traffic: a header directive
    // resolves through DELEGATION_TARGETS, an unknown target
    // dead-letters with a trace, and a plain message falls back to
    // execPM triage because a DM channel has no channel default.
    const discovered = await discoverDMChannels(client);
    if (discovered.error && client.conversations && typeof client.conversations.list === 'function') {
      console.error(`[directiveScan] DM discovery failed (configured channels still scanned): ${discovered.error}`);
    }
    const scanChannels = mergeScanChannels(channels, discovered.channels);
    for (const channel of scanChannels) {
      const s = await scanChannel(state, channel);
      out.channels.push(s);
      out.registered += s.registered;
      out.roadblocks += s.roadblocks;
      out.deadLettered += s.deadLettered;
      out.missed += s.missed;
    }
    return out;
  }

  return { scanChannel, scanAll, channels: channels.slice() };
}

// One full intake cycle. Stage order is the starvation guarantee (see
// header). deps:
//   client     Slack WebClient (drains init agents; consume posts)
//   intake     the durable intake store
//   scanner    createDirectiveScanner(...) bound to the same intake
//   finalize   engine/directiveFinalize (init'ed by the caller)
//   loadState  () => poll state object
//   saveState  (state) => void — called after EVERY stage
//   retirement retirement tracker or null
async function runIntakeCycle({ client, intake, scanner, finalize, loadState, saveState, retirement = null } = {}) {
  if (!intake || !scanner || !finalize || !loadState || !saveState) {
    throw new Error('runIntakeCycle requires { intake, scanner, finalize, loadState, saveState }');
  }
  const state = loadState();

  // Stage 1 — SCAN FIRST. New directives register before any drain or
  // finalize work can consume the cycle.
  const scan = await scanner.scanAll(state);
  saveState(state);

  // Stage 2 — drains register queued work into the intake. The shared
  // drain functions build delegation items; here each item's execution
  // sink is the intake (the dispatch loop runs it as a workflow), not
  // an in-process call.
  const drainedItems = [];
  finalize.drainDeadLetterRequeues(state, client, drainedItems);
  finalize.drainPendingRetry(state, client, drainedItems);
  let drainedRegistered = 0;
  let drainedRequeuedBack = 0;
  for (const item of drainedItems) {
    try {
      await intake.register({
        channel: item.channel,
        ts: item.m.ts,
        msgTs: item.msgTs,
        agentId: item.agentId,
        text: item.text,
        checkpointRunId: directiveRunId(item.channel, item.m.ts),
        kind: 'directive',
        requeues: item.requeues || 0,
      });
      drainedRegistered++;
    } catch (e) {
      // Never lose a drained directive: it goes back to the retry
      // queue and registers on a later cycle.
      console.error(`[directiveScan] drain registration failed for ${item.channel}:${item.m.ts} — re-queuing:`, e.message);
      finalize.queueRetry(state, item);
      drainedRequeuedBack++;
    }
  }
  saveState(state);

  // Stage 3 — consume settled records through the shared finalize path.
  const consumed = await finalize.consumeSettledIntakeRecords({ intake, state, client });
  saveState(state);

  if (retirement) {
    try {
      retirement.recordScanCycle();
      if (consumed.directives > 0) retirement.recordEngineFinalized(consumed.directives);
    } catch (e) {
      console.error('[directiveScan] retirement recording failed:', e.message);
    }
  }

  const summary = { scan, drainedRegistered, drainedRequeuedBack, consumed };
  console.log(`[directiveScan] intake cycle: scanned-registered=${scan.registered} drained-registered=${drainedRegistered} finalized=${consumed.consumed}`);
  return summary;
}

module.exports = {
  parseDelegationHeader,
  resolveAgentId,
  createDirectiveScanner,
  runIntakeCycle,
  DEFAULT_CHANNELS,
  DEFAULT_AGENT_IDS,
};
