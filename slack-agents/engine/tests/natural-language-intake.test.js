// natural-language-intake.test.js — US-FW-050 (registry US-130):
// natural-language intake for plain human messages in crew channels.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/naturalLanguageIntake.js, does NOT exist yet — this
// suite is RED until it lands, and the scanner integration in
// engine/directiveScan.js / engine/directivePoll.js lands with it.
//
// Origin: Gate 3 persona campaign finding PF-3 (2026-11-28) — the
// persona prompt "morning — quick test, reply in thread" in
// #staging-management got no reply and no acknowledgement after
// 12.1 minutes; the scanner advances its watermark past every
// message that is neither a [ROADBLOCK: …] nor a parseable
// [from: …] header, so a plain human message is skipped silently.
//
// The contract pinned here (all pure / injected; no network):
//  - classifyNaturalMessage({ text, user, botUserId }) ->
//    'header' | 'bot' | 'empty' | 'natural'
//  - routeNaturalMessage({ channel, channelDefaults }) -> agentId
//    (channel default, else 'execPM' triage, else null)
//  - buildNaturalIntakeRecord({ channel, ts, text, agentId }) ->
//    the durable intake record (kind 'natural', text verbatim)
//  - buildAckText({ agentId }) -> threaded acknowledgement text
//    naming the picking-up agent
//  - naturalDeadLetter({ channel, ts, text }) -> durable trace
//    with reason 'natural_unroutable' (never a silent skip)
'use strict';

const {
  classifyNaturalMessage,
  routeNaturalMessage,
  buildNaturalIntakeRecord,
  buildAckText,
  naturalDeadLetter,
} = require('../../utils/naturalLanguageIntake');

const BOT = 'U0BOT000001';
const HUMAN = 'U0HUMAN0001';
const PF3_TEXT = 'morning — quick test, reply in thread';

describe('naturalLanguageIntake — classification (US-130)', () => {
  test('NL-a a plain human message is classified natural (the PF-3 shape)', () => {
    expect(classifyNaturalMessage({ text: PF3_TEXT, user: HUMAN, botUserId: BOT })).toBe('natural');
    expect(classifyNaturalMessage({ text: 'Can you check the board?', user: HUMAN, botUserId: BOT })).toBe('natural');
  });

  test('NL-b a parseable delegation header is left to the directive path', () => {
    expect(classifyNaturalMessage({ text: '[from: CEO → CTO] Fix the thing', user: HUMAN, botUserId: BOT })).toBe('header');
    expect(classifyNaturalMessage({ text: '[from: CEO -> CTO] Fix the thing', user: HUMAN, botUserId: BOT })).toBe('header');
  });

  test('NL-c the bot never routes its own output, and empty text is ignored', () => {
    expect(classifyNaturalMessage({ text: PF3_TEXT, user: BOT, botUserId: BOT })).toBe('bot');
    expect(classifyNaturalMessage({ text: '', user: HUMAN, botUserId: BOT })).toBe('empty');
    expect(classifyNaturalMessage({ text: '   ', user: HUMAN, botUserId: BOT })).toBe('empty');
    expect(classifyNaturalMessage({ text: undefined, user: HUMAN, botUserId: BOT })).toBe('empty');
  });
});

describe('naturalLanguageIntake — routing (US-130)', () => {
  test('NL-d the channel default agent receives the message', () => {
    expect(routeNaturalMessage({ channel: 'C-MAIN', channelDefaults: { 'C-MAIN': 'execPM' } })).toBe('execPM');
    expect(routeNaturalMessage({ channel: 'C-RESEARCH', channelDefaults: { 'C-RESEARCH': 'cro' } })).toBe('cro');
  });

  test('NL-e a channel with no configured default falls back to execPM triage', () => {
    expect(routeNaturalMessage({ channel: 'C-UNKNOWN', channelDefaults: {} })).toBe('execPM');
    expect(routeNaturalMessage({ channel: 'C-UNKNOWN', channelDefaults: undefined })).toBe('execPM');
  });

  test('NL-f routing can report unresolvable when triage is explicitly disabled', () => {
    expect(routeNaturalMessage({ channel: 'C-X', channelDefaults: {}, triageAgentId: null })).toBeNull();
  });
});

describe('naturalLanguageIntake — records, ack, trace (US-130)', () => {
  test('NL-g the intake record is durable-shaped and preserves the text verbatim', () => {
    const rec = buildNaturalIntakeRecord({ channel: 'C-MAIN', ts: '1795904534.258049', text: PF3_TEXT, agentId: 'execPM' });
    expect(rec).toMatchObject({ channel: 'C-MAIN', ts: '1795904534.258049', agentId: 'execPM', kind: 'natural' });
    expect(rec.text).toBe(PF3_TEXT);
  });

  test('NL-h the acknowledgement names the picking-up agent and promises a threaded reply', () => {
    const ack = buildAckText({ agentId: 'execPM' });
    expect(typeof ack).toBe('string');
    expect(ack.length).toBeGreaterThan(0);
    expect(ack).toMatch(/execPM|Exec PM/i);
  });

  test('NL-i an unroutable natural message produces a durable natural_unroutable trace, not silence', () => {
    const entry = naturalDeadLetter({ channel: 'C-X', ts: '1795904534.258049', text: PF3_TEXT });
    expect(entry).toMatchObject({ channel: 'C-X', ts: '1795904534.258049', agentId: null, reason: 'natural_unroutable' });
    // Same no-resurrect rule as the Gate 1 dead-letter traces:
    // no requeueAt and no fullText, so the drain can never
    // re-register it as a directive.
    expect(entry.requeueAt).toBeUndefined();
    expect(entry.fullText).toBeUndefined();
  });
});
