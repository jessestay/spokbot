// utils/naturalReplyQuality.js — US-FW-051 (registry US-131):
// conversational natural messages get a plain conversational reply.
//
// Gate 3 persona campaign PF-3 retest (2026-11-28): US-130 intake
// fixed the silent stall, but the substantive Exec PM reply said
// "I cannot post to Slack channels directly" while replying in
// Slack and asked for a Vikunja task ID the person never mentioned.
// Root cause: the poller handed conversational messages to the
// agent's full task-oriented generation path. This module is the
// shared decision layer for that execution path:
//
//  - classifyNaturalIntent separates conversational messages
//    (greetings, acknowledgements, tests asking for no work) from
//    tasks (action requests) and questions (information requests);
//  - buildConversationalReply is the deterministic plain reply for
//    conversational intent — it names the agent, carries no engine
//    header, and asks for no tool inputs, so it can serve both as
//    the direct reply and as the fallback when a model reply fails
//    the quality check;
//  - checkNaturalReplyQuality flags, for conversational intent
//    only, replies that claim a false capability limit or solicit
//    inputs for a tool domain the original message never mentioned.
//    Task-intent replies are never flagged: asking for a missing
//    task input is legitimate there.
'use strict';

const { AGENT_DISPLAY_NAMES } = require('./naturalLanguageIntake');

const TASK_VERBS = /\b(post|comment|create|update|delete|send|write|add|publish|schedule|fix|implement|run|fetch|review|deploy|build|launch|assign|file|upload|download)\b/i;
const QUESTION_START = /^\s*(what|who|whom|whose|when|where|why|how|is|are|was|were|do|does|did|can|could|would|should)\b/i;
const GREETING_OR_ACK = /^\s*(good\s+)?(morning|afternoon|evening|hello|hi|hey|thanks|thank you|great|perfect|awesome|nice|got it|ok|okay|sounds good)\b/i;

function classifyNaturalIntent({ text } = {}) {
  const t = String(text || '').trim();
  if (!t) return 'conversational';
  // Explicit test messages ask for no work, however they are phrased.
  if (/\b(quick test|test message|just testing|testing,?\s*1|reply in thread)\b/i.test(t)
    && !TASK_VERBS.test(t.replace(/\breply\b/gi, ''))) {
    return 'conversational';
  }
  if (/\?\s*$/.test(t) || QUESTION_START.test(t)) return 'question';
  if (GREETING_OR_ACK.test(t) && !TASK_VERBS.test(t)) return 'conversational';
  if (TASK_VERBS.test(t)) return 'task';
  if (/\?$/.test(t)) return 'question';
  return 'conversational';
}

function buildConversationalReply({ text, agentId } = {}) {
  const name = AGENT_DISPLAY_NAMES[agentId] || agentId || 'Exec PM';
  const t = String(text || '');
  let opener = 'Hi there';
  if (/\bmorning\b/i.test(t)) opener = 'Morning';
  else if (/\bafternoon\b/i.test(t)) opener = 'Afternoon';
  else if (/\bevening\b/i.test(t)) opener = 'Evening';
  else if (/\b(hello|hi|hey)\b/i.test(t)) opener = 'Hello';
  else if (/\b(thanks|thank you)\b/i.test(t)) opener = 'Anytime';
  return `${opener}! ${name} here — replying here in this thread. Message received, all good on my end.`;
}

function checkNaturalReplyQuality(replyText, { originalText, intent } = {}) {
  if (intent !== 'conversational') return [];
  const reply = String(replyText || '');
  const original = String(originalText || '');
  const violations = [];

  // false_capability: claiming the agent cannot post to Slack while
  // the reply itself is being posted to Slack.
  if (/\b(cannot|can't|can not|unable to|not able to)\b[^.!?]{0,60}\bpost\b[^.!?]{0,60}\bslack\b/i.test(reply)
    || /\b(cannot|can't|can not)\s+post\b/i.test(reply)) {
    violations.push({
      kind: 'false_capability',
      detail: 'reply claims the agent cannot post to Slack while replying in Slack',
    });
  }

  // unrelated_solicitation: asking for inputs belonging to a tool
  // domain the original message never mentioned (e.g. a Vikunja
  // task ID / comment text in reply to a greeting or test).
  const replyLower = reply.toLowerCase();
  const originalLower = original.toLowerCase();
  const asksForInput = /\b(provide|please give|what is|which|task id|comment text|could you)\b/i.test(reply);
  if (asksForInput && !originalLower.includes('vikunja') && replyLower.includes('vikunja')) {
    violations.push({
      kind: 'unrelated_solicitation',
      detail: 'reply solicits Vikunja inputs the original message never mentioned',
    });
  } else if (asksForInput && !/\btask\b/i.test(originalLower) && /\btask id\b/i.test(replyLower)) {
    violations.push({
      kind: 'unrelated_solicitation',
      detail: 'reply solicits a task ID the original message never mentioned',
    });
  }

  return violations;
}

module.exports = {
  classifyNaturalIntent,
  buildConversationalReply,
  checkNaturalReplyQuality,
};
