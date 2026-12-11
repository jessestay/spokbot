// dm-intake-wiring.test.js — US-FW-067 (registry US-147), wiring half:
// the engine scanner discovers DM conversations and scans them, and
// a Bot-authored message inside a DM channel is never intaken.
//
// Written tests-first for the wiring fix found live on 2026-11-30:
// the first staging cycle with DM discovery registered the crew's
// own top-level DM notifications to the user ("Heads up — N things
// need you…", bot-authored, in the Bot's DM channel with the user)
// as natural human intake — 24 stale retry entries. In a channel,
// crew output is always a threaded reply (the existing guard); in
// a DM, the crew's own output is top-level by nature (DM
// notifications), so bot authorship alone must ignore it there.
// This is routeDMMessage's bot_authored rule (DM-e) applied at the
// intake path. Human-authored DM messages are unaffected.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-dmw-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

const CH = 'C0ASH4TF604'; // #management
const DM = 'D0DM0000001';

function fakeClient(messagesByChannel, dmChannels) {
  return {
    conversations: {
      history: jest.fn(async ({ channel }) => ({ messages: (messagesByChannel[channel] || []).slice() })),
      replies: jest.fn(async () => ({ messages: [] })),
      list: jest.fn(async () => ({ ok: true, channels: dmChannels.map((id) => ({ id, is_im: true })) })),
    },
    chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000001' })) },
  };
}

function makeScanner(messagesByChannel, dmChannels) {
  const scanMod = require('../directiveScan');
  const { createIntakeStore } = require('../directiveIntake');
  const intakeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-dmw-intake-'));
  const intake = createIntakeStore(intakeDir);
  const client = fakeClient(messagesByChannel, dmChannels);
  const scanner = scanMod.createDirectiveScanner({
    client,
    intake,
    channels: [CH],
    roadblocksPath: path.join(TMP, '.roadblocks.json'),
  });
  return { scanner, intake };
}

describe('dmIntake wiring — scanner discovery + DM bot guard (US-147)', () => {
  test('W-a scanAll discovers a DM channel and registers a human DM message as natural execPM intake', async () => {
    const { scanner, intake } = makeScanner(
      { [CH]: [], [DM]: [{ ts: '1700000100.000100', user: 'U0USER00001', text: 'Can you check where my draft stands?' }] },
      [DM],
    );
    const state = {};
    const out = await scanner.scanAll(state);
    expect(out.registered).toBe(1);
    const rec = await intake.get(`${DM}:1700000100.000100`);
    expect(rec).toBeTruthy();
    expect(rec.agentId).toBe('execPM');
    expect(rec.kind).toBe('natural');
    expect(state[DM]).toBe('1700000100.000100');
  });

  test('W-b a top-level bot-authored message in a DM channel is never intaken', async () => {
    const { scanner, intake } = makeScanner(
      {
        [CH]: [],
        [DM]: [{ ts: '1700000200.000200', user: 'U0BOT000001', bot_id: 'B0BOT', text: "Heads up — 17 things need you, so I'm pinging you directly:" }],
      },
      [DM],
    );
    const state = {};
    const out = await scanner.scanAll(state);
    expect(out.registered).toBe(0);
    expect(await intake.get(`${DM}:1700000200.000200`)).toBeFalsy();
    expect(state[DM]).toBe('1700000200.000200'); // watermark still advances
  });

  test('W-c a header directive in a DM channel registers for the resolved agent', async () => {
    const { scanner, intake } = makeScanner(
      { [CH]: [], [DM]: [{ ts: '1700000300.000300', user: 'U0USER00001', text: '[from: CEO → Lawyer] Review the attached clause at https://example.com/clause, please.' }] },
      [DM],
    );
    const state = {};
    const out = await scanner.scanAll(state);
    expect(out.registered).toBe(1);
    const rec = await intake.get(`${DM}:1700000300.000300`);
    expect(rec).toBeTruthy();
    expect(rec.agentId).toBe('lawyer');
  });
});
