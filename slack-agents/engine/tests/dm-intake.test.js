// dm-intake.test.js — US-FW-067 (registry US-147):
// DM intake: a direct message to a Bot is discovered,
// scanned, and routed the same way a channel message is.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/dmIntake.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: persona campaign row #14 (Slack surface: Bots in
// channels/DMs), scored WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT
// on 2026-11-29. Channels are proven live (Gate 2 soak re-run,
// PF-3), and utils/dm.js already provides DM sending helpers
// and DM-event classification for the event-driven path — but
// the polling intake paths (engine/directiveScan.js,
// engine/directivePoll.js) scan only the listed channel IDs,
// so a user DMing a Bot gets no intake at all in this tree.
//
// The contract pinned here (all pure / fake-client; no network):
//  - isDMChannelId(id) -> true only for 'D'-prefixed ids
//  - discoverDMChannels(client) -> { channels, error }:
//      conversations.list(types 'im,mpim') ids on success;
//      { channels: [], error: <message> } on failure, never throws
//  - mergeScanChannels(channelIds, dmIds) -> configured channels
//      first in order, then DM ids, deduped, invalid dropped
//  - routeDMMessage({ channel, text, botUserId, userId }) ->
//      null for a non-DM channel;
//      { kind: 'ignore', reason: 'bot_authored' } for the Bot's
//        own messages;
//      { kind: 'directive', agentId } for a header directive,
//        resolved through DELEGATION_TARGETS;
//      { kind: 'unknown_target', target } for a header naming
//        no roster agent;
//      { kind: 'natural', agentId: 'execPM' } otherwise
'use strict';

const {
  isDMChannelId,
  discoverDMChannels,
  mergeScanChannels,
  routeDMMessage,
} = require('../../utils/dmIntake');

const BOT = 'U0BOT000001';
const USER = 'U0USER00001';
const DM = 'D0DM0000001';

describe('dmIntake — DM intake for the polling paths (US-147)', () => {
  test('DM-a only a D-prefixed id classifies as a DM channel', () => {
    expect(isDMChannelId(DM)).toBe(true);
    expect(isDMChannelId('C0ASH4TF604')).toBe(false);
    expect(isDMChannelId('G0GROUP0001')).toBe(false);
    expect(isDMChannelId('')).toBe(false);
    expect(isDMChannelId(null)).toBe(false);
    expect(isDMChannelId(undefined)).toBe(false);
    expect(isDMChannelId(42)).toBe(false);
  });

  test('DM-b discovery returns exactly the DM conversation ids and no error', async () => {
    const client = {
      conversations: {
        list: jest.fn(async (args) => {
          expect(args.types).toContain('im');
          return {
            ok: true,
            channels: [
              { id: 'C0ASH4TF604', is_im: false },
              { id: DM, is_im: true },
              { id: 'D0DM0000002', is_im: true },
            ],
          };
        }),
      },
    };
    const res = await discoverDMChannels(client);
    expect(res.error).toBeNull();
    expect(res.channels).toEqual([DM, 'D0DM0000002']);
  });

  test('DM-c discovery failure returns an empty list and the error, and never throws', async () => {
    const client = {
      conversations: {
        list: jest.fn(async () => { throw new Error('ratelimited'); }),
      },
    };
    const res = await discoverDMChannels(client);
    expect(res.channels).toEqual([]);
    expect(res.error).toMatch(/ratelimited/);
  });

  test('DM-d the merged scan list keeps channels first, dedupes, and drops invalid ids', () => {
    const merged = mergeScanChannels(
      ['C0ASH4TF604', 'C0ASDH1HC1Y'],
      [DM, 'C0ASH4TF604', DM, 'not-a-channel', 'D0DM0000002', null],
    );
    expect(merged).toEqual(['C0ASH4TF604', 'C0ASDH1HC1Y', DM, 'D0DM0000002']);
  });

  test('DM-e a message the Bot itself authored is ignored as bot_authored', () => {
    const res = routeDMMessage({
      channel: DM,
      text: '[from: CEO → CTO] Do the thing.',
      botUserId: BOT,
      userId: BOT,
    });
    expect(res).toEqual({ kind: 'ignore', reason: 'bot_authored' });
  });

  test('DM-f a header directive in a DM resolves through the delegation table', () => {
    const res = routeDMMessage({
      channel: DM,
      text: '[from: CEO → Lawyer] Review the attached clause, please.',
      botUserId: BOT,
      userId: USER,
    });
    expect(res).toEqual({ kind: 'directive', agentId: 'lawyer' });
    const alias = routeDMMessage({
      channel: DM,
      text: '[from: CEO → Researcher] Summarize spokbot.org for me.',
      botUserId: BOT,
      userId: USER,
    });
    expect(alias).toEqual({ kind: 'directive', agentId: 'cro' });
  });

  test('DM-g a header naming no roster agent classifies as unknown_target with the target kept', () => {
    const res = routeDMMessage({
      channel: DM,
      text: '[from: CEO → Wizard] Cast something helpful.',
      botUserId: BOT,
      userId: USER,
    });
    expect(res.kind).toBe('unknown_target');
    expect(res.target).toMatch(/wizard/i);
  });

  test('DM-h a plain-language DM classifies as natural work for execPM triage', () => {
    const res = routeDMMessage({
      channel: DM,
      text: 'Can you check where my launch post draft stands?',
      botUserId: BOT,
      userId: USER,
    });
    expect(res).toEqual({ kind: 'natural', agentId: 'execPM' });
  });

  test('DM-i DM routing returns null for a message from an ordinary channel', () => {
    const res = routeDMMessage({
      channel: 'C0ASH4TF604',
      text: '[from: CEO → CTO] Do the thing.',
      botUserId: BOT,
      userId: USER,
    });
    expect(res).toBeNull();
  });
});
