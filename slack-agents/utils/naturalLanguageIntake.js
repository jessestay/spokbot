// utils/naturalLanguageIntake.js — US-FW-050 (registry US-130):
// natural-language intake for plain human messages in crew channels.
//
// Gate 3 persona campaign finding PF-3 (2026-11-28): a plain human
// message ("morning — quick test, reply in thread") in a crew channel
// got no reply and no acknowledgement, because both intake paths
// (engine/directiveScan.js, engine/directivePoll.js) advanced their
// watermarks past every message that was neither a [ROADBLOCK: …]
// nor a parseable [from: X → Y] header. This module is the shared
// decision layer both paths use for those messages, so the two
// intake paths cannot drift on natural intake either:
//
//  - a parseable delegation header belongs to the directive path
//    (never double-registered);
//  - the crew bot's own messages and empty messages are ignored;
//  - every other human message is registered as durable intake work
//    of kind 'natural', routed to the channel's default agent, or to
//    execPM (the operations/triage role) when the channel has no
//    configured default;
//  - when no agent can be resolved at all, the outcome is a durable
//    dead-letter trace with reason 'natural_unroutable' — never a
//    silent skip (the Gate 1 Fix 2 rule applied to natural intake).
'use strict';

// Lazy-required inside classifyNaturalMessage: engine/directiveScan.js
// requires this module, so a top-level require here would be circular
// and capture an unfinished exports object.
function parseDelegationHeader(text) {
  return require('../engine/directiveScan').parseDelegationHeader(text);
}

// Display names used in acknowledgement text. Keys are agent IDs.
const AGENT_DISPLAY_NAMES = {
  execPM: 'Exec PM',
  cmo: 'CMO',
  cco: 'CCO',
  cfo: 'CFO',
  cro: 'CRO',
  cto: 'CTO',
  cuxo: 'CUXO',
  jobcoach: 'Job Coach',
  lawyer: 'Lawyer',
  facebook: 'Facebook',
  hr: 'HR',
  worf: 'Worf',
};

function classifyNaturalMessage({ text, user, botUserId } = {}) {
  if (botUserId && user && user === botUserId) return 'bot';
  if (!text || !String(text).trim()) return 'empty';
  if (parseDelegationHeader(text)) return 'header';
  return 'natural';
}

function routeNaturalMessage({ channel, channelDefaults, triageAgentId = 'execPM' } = {}) {
  if (channelDefaults && channel && channelDefaults[channel]) return channelDefaults[channel];
  return triageAgentId || null;
}

function buildNaturalIntakeRecord({ channel, ts, text, agentId } = {}) {
  return {
    channel,
    ts,
    agentId,
    text,
    kind: 'natural',
  };
}

function buildAckText({ agentId } = {}) {
  const name = AGENT_DISPLAY_NAMES[agentId] || agentId || 'Exec PM';
  return `Got it — ${name} (${agentId}) picked this up. I'll reply here in this thread.`;
}

function naturalDeadLetter({ channel, ts, text } = {}) {
  return {
    channel,
    ts,
    agentId: null,
    text: String(text || '').slice(0, 200),
    failedAt: new Date().toISOString(),
    reason: 'natural_unroutable',
  };
}

module.exports = {
  classifyNaturalMessage,
  routeNaturalMessage,
  buildNaturalIntakeRecord,
  buildAckText,
  naturalDeadLetter,
  AGENT_DISPLAY_NAMES,
};
