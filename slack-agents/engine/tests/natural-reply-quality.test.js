// natural-reply-quality.test.js — US-FW-051 (registry US-131):
// conversational natural messages get a plain conversational reply.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/naturalReplyQuality.js, does NOT exist yet — this suite
// is RED until it lands, and the natural-intake execution wiring in
// engine/directivePoll.js (conversational intent short-circuit +
// quality check with deterministic fallback) lands with it.
//
// Origin: Gate 3 persona campaign PF-3 retest (2026-11-28) — US-130
// intake fixed the silent stall (ack ~9s, routed to execPM), but the
// substantive reply (ts 1795920175.875279) said "I cannot post to
// Slack channels directly" while replying in Slack, and answered the
// trivial prompt "morning — quick test, reply in thread" by asking
// for a Vikunja task ID and comment text. Root cause: directivePoll
// wraps natural messages as synthetic delegations and hands them to
// the agent's full task-oriented generation path. PF-3 scored
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT (non-pass).
//
// The contract pinned here (all pure / injected; no network):
//  - classifyNaturalIntent({ text }) ->
//    'conversational' | 'task' | 'question'
//  - buildConversationalReply({ text, agentId }) -> plain in-thread
//    reply naming the agent; no header, no tool menu, no input ask
//  - checkNaturalReplyQuality(replyText, { originalText, intent })
//    -> [{ kind: 'false_capability' | 'unrelated_solicitation', ... }]
//    (conversational intent only; silent for task intent and for
//    clean conversational replies)
'use strict';

const {
  classifyNaturalIntent,
  buildConversationalReply,
  checkNaturalReplyQuality,
} = require('../../utils/naturalReplyQuality');

const PF3_TEXT = 'morning — quick test, reply in thread';
const PF3_BAD_REPLY = '[from: Exec PM → Human] I cannot post to Slack channels directly. '
  + 'However, I can help you log a comment on a Vikunja task. '
  + 'Could you please provide: 1. The Vikunja task ID 2. The comment text you would like to add?';

describe('naturalReplyQuality — intent classification (US-131)', () => {
  test('RQ-a the PF-3 test message is conversational, not a task', () => {
    expect(classifyNaturalIntent({ text: PF3_TEXT })).toBe('conversational');
    expect(classifyNaturalIntent({ text: 'good morning team' })).toBe('conversational');
    expect(classifyNaturalIntent({ text: 'thanks, that worked!' })).toBe('conversational');
  });

  test('RQ-b action requests are tasks and information requests are questions', () => {
    expect(classifyNaturalIntent({ text: 'Please comment on Vikunja task 1282 saying the soak passed' })).toBe('task');
    expect(classifyNaturalIntent({ text: 'Post the standup summary to the content channel' })).toBe('task');
    expect(classifyNaturalIntent({ text: 'What is the title of spokbot.org?' })).toBe('question');
  });
});

describe('naturalReplyQuality — conversational reply (US-131)', () => {
  test('RQ-c the deterministic reply is plain, names the agent, and asks for nothing', () => {
    const reply = buildConversationalReply({ text: PF3_TEXT, agentId: 'execPM' });
    expect(typeof reply).toBe('string');
    expect(reply.length).toBeGreaterThan(0);
    expect(reply).toMatch(/Exec PM/);
    expect(reply).not.toMatch(/\[from:/i);
    expect(reply.toLowerCase()).not.toMatch(/vikunja|task id|cannot post|can't post/);
  });

  test('RQ-d the deterministic reply passes the quality check with zero violations', () => {
    const reply = buildConversationalReply({ text: PF3_TEXT, agentId: 'execPM' });
    expect(checkNaturalReplyQuality(reply, { originalText: PF3_TEXT, intent: 'conversational' })).toEqual([]);
  });
});

describe('naturalReplyQuality — quality check (US-131)', () => {
  test('RQ-e a reply claiming it cannot post to Slack is a false_capability violation', () => {
    const violations = checkNaturalReplyQuality(PF3_BAD_REPLY, { originalText: PF3_TEXT, intent: 'conversational' });
    expect(violations.map(v => v.kind)).toContain('false_capability');
  });

  test('RQ-f soliciting Vikunja inputs the person never mentioned is an unrelated_solicitation violation', () => {
    const violations = checkNaturalReplyQuality(PF3_BAD_REPLY, { originalText: PF3_TEXT, intent: 'conversational' });
    expect(violations.map(v => v.kind)).toContain('unrelated_solicitation');
  });

  test('RQ-g a clean conversational reply has no violations', () => {
    const violations = checkNaturalReplyQuality(
      'Morning! Replying here in the thread — test received, all good on my end.',
      { originalText: PF3_TEXT, intent: 'conversational' },
    );
    expect(violations).toEqual([]);
  });

  test('RQ-h task intent: asking for a missing task input is legitimate and unflagged', () => {
    const violations = checkNaturalReplyQuality(
      'Happy to add that comment — which Vikunja task ID should it go on?',
      { originalText: 'Please add a comment to the Vikunja task saying the soak passed', intent: 'task' },
    );
    expect(violations).toEqual([]);
  });
});
