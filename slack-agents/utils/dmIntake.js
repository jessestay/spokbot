// utils/dmIntake.js — US-FW-067 (registry US-147):
// DM intake for the polling intake paths.
//
// Persona campaign row #14 (2026-11-29): channels are proven live,
// but engine/directiveScan.js and engine/directivePoll.js scanned
// only their listed channel IDs — no DM channel was ever
// discovered or scanned, so a user DMing a Bot got no intake at
// all. utils/dm.js already provides DM *sending* helpers and
// DM-event classification for the event-driven path; this module
// is the missing polling-side layer, shared by BOTH intake paths
// so they cannot drift (the Gate 1 Fix 1 rule):
//
//  - isDMChannelId: the same D-prefix semantics utils/dm.js uses.
//  - discoverDMChannels: ask Slack which DM conversations exist
//    (conversations.list, types im,mpim). Failure is a value
//    ({ channels: [], error }), never a throw into the poller and
//    never an invented channel.
//  - mergeScanChannels: configured channels first, in order, then
//    discovered DM channels, de-duplicated, invalid ids dropped —
//    Gate 1 channel coverage cannot regress by adding DMs.
//  - routeDMMessage: per-message classification for a DM channel.
//    The Bot's own messages are ignored; a [from: X → Y] header is
//    resolved through the same DELEGATION_TARGETS table the
//    channel paths use (aliases included); a header naming no
//    roster agent classifies as unknown_target (the caller leaves
//    the Gate 1 durable dead-letter trace); any other message is
//    natural work for execPM triage — a DM has no channel default,
//    the same fallback unlisted channels get. Non-DM channels
//    classify as null: DM routing never claims channel traffic.
'use strict';

const { DELEGATION_TARGETS } = require('../config');
const { isDMChannelId } = require('./dm');

// Lazy-required for the same reason as naturalLanguageIntake:
// engine/directiveScan.js requires this module, so a top-level
// require of the scanner here would be circular.
function parseDelegationHeader(text) {
  return require('../engine/directiveScan').parseDelegationHeader(text);
}

const CHANNEL_ID_RE = /^[CDG][A-Za-z0-9]+$/;

function isChannelOrDMId(id) {
  return typeof id === 'string' && CHANNEL_ID_RE.test(id);
}

async function discoverDMChannels(client) {
  try {
    if (!client || !client.conversations || typeof client.conversations.list !== 'function') {
      return { channels: [], error: 'slack client has no conversations.list' };
    }
    const res = await client.conversations.list({ types: 'im,mpim' });
    const found = (res && Array.isArray(res.channels) ? res.channels : [])
      .map((c) => (c && typeof c.id === 'string' ? c.id : null))
      .filter((id) => isDMChannelId(id));
    return { channels: found, error: null };
  } catch (e) {
    return { channels: [], error: (e && e.message) || String(e) };
  }
}

function mergeScanChannels(channelIds, dmChannelIds) {
  const out = [];
  const seen = new Set();
  for (const id of [...(channelIds || []), ...(dmChannelIds || [])]) {
    if (!isChannelOrDMId(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function routeDMMessage({ channel, text, botUserId, userId } = {}) {
  if (!isDMChannelId(channel)) return null;
  if (botUserId && userId && userId === botUserId) {
    return { kind: 'ignore', reason: 'bot_authored' };
  }
  const dm = parseDelegationHeader(text || '');
  if (dm) {
    const toName = String(dm.to || '').toLowerCase().replace(/[\s-]+/g, '');
    const agentId = DELEGATION_TARGETS[toName];
    if (agentId) return { kind: 'directive', agentId };
    return { kind: 'unknown_target', target: dm.to };
  }
  return { kind: 'natural', agentId: 'execPM' };
}

module.exports = {
  isDMChannelId,
  discoverDMChannels,
  mergeScanChannels,
  routeDMMessage,
};
