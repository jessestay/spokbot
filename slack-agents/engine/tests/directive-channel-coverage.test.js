// directive-channel-coverage — Gate 1 Fix 1 (mini-soak 2026-11-21, orders #2/#6):
// directives posted to #research were never picked up because neither intake
// path scans that channel. The Researcher (CRO) lives in #research
// (config.js CHANNEL_IDS.research), so orders posted where the role works
// must be seen.
//
// Criteria:
//   CC-a  the engine scanner's default channel list includes #research
//         alongside #management and #marketing.
//   CC-b  a [from: CEO → CRO] directive posted in #research is registered
//         in the intake by a scanner built with DEFAULT channels (no
//         caller-supplied channel list), and the #research watermark
//         advances exactly to it.
//   CC-c  the fallback poller's channel list (directivePoll.CHANNELS)
//         includes #research as well — the two intake paths must not
//         drift apart on channel coverage again.
//   CC-d  the channel IDs used come from the team's own channel map:
//         #research is the ID config.js assigns to "research".
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-cc-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

const { CHANNEL_IDS } = require('../../config');
const RESEARCH = CHANNEL_IDS.research; // C0ASH4ZHGQL
const MANAGEMENT = CHANNEL_IDS.management;
const MARKETING = CHANNEL_IDS.marketing;

function fakeClient(messagesByChannel) {
  return {
    conversations: {
      history: jest.fn(async ({ channel }) => ({ messages: (messagesByChannel[channel] || []).slice() })),
      replies: jest.fn(async () => ({ messages: [] })),
    },
    chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000001' })) },
  };
}

describe('Gate 1 Fix 1 — #research channel coverage', () => {
  test('CC-d: config maps research/management/marketing to concrete channel IDs', () => {
    expect(RESEARCH).toMatch(/^C[A-Z0-9]+$/);
    expect(MANAGEMENT).toMatch(/^C[A-Z0-9]+$/);
    expect(MARKETING).toMatch(/^C[A-Z0-9]+$/);
    expect(new Set([RESEARCH, MANAGEMENT, MARKETING]).size).toBe(3);
  });

  test('CC-a: engine scanner DEFAULT_CHANNELS includes #research, #management, #marketing', () => {
    const scanMod = require('../directiveScan');
    expect(scanMod.DEFAULT_CHANNELS).toEqual(expect.arrayContaining([RESEARCH, MANAGEMENT, MARKETING]));
  });

  test('CC-b: a CRO directive posted in #research is registered by a default-channel scanner', async () => {
    const scanMod = require('../directiveScan');
    const { createIntakeStore } = require('../directiveIntake');
    const intakeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-cc-intake-'));
    const intake = createIntakeStore(intakeDir);
    const msg = { ts: '1796000000.000100', text: '[from: CEO → CRO] fetch the site and write a 3-point summary' };
    const client = fakeClient({ [RESEARCH]: [msg] });
    // No `channels` passed — the defaults are what production/staging run with.
    const scanner = scanMod.createDirectiveScanner({ client, intake });
    expect(scanner.channels).toEqual(expect.arrayContaining([RESEARCH]));
    const state = {};
    const summary = await scanner.scanAll(state);
    expect(summary.registered).toBe(1);
    expect(state[RESEARCH]).toBe(msg.ts);
    const rec = await intake.get(`${RESEARCH}:${msg.ts}`);
    expect(rec).toBeTruthy();
    expect(rec.agentId).toBe('cro');
  });

  test('CC-c: fallback poller CHANNELS includes #research, #management, #marketing', () => {
    const poll = require('../directivePoll');
    expect(Array.isArray(poll.CHANNELS)).toBe(true);
    expect(poll.CHANNELS).toEqual(expect.arrayContaining([RESEARCH, MANAGEMENT, MARKETING]));
  });
});
