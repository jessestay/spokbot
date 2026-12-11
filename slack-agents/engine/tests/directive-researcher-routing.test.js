// directive-researcher-routing — Gate 2 live finding (mini-soak re-run,
// 2026-11-27): directive #2, addressed "[from: CEO → Researcher]" in
// #research, was dead-lettered as unknown_target. DELEGATION_TARGETS had
// 'research' → cro but no 'researcher' entry — the exact role name the
// soak kit (and Jesse) uses. Fix 1 made #research scanned and Fix 2 made
// the failure leave a durable trace (which is how this was caught), but
// the routing itself still dropped the directive. The research role in
// this roster IS cro (Chief Research Officer).
//
// Criteria:
//   RR-a  the shared resolver maps 'Researcher' to cro and the raw table
//         carries the 'researcher' key.
//   RR-b  a [from: CEO → Researcher] directive scanned by the engine
//         scanner is registered in the durable intake with agentId 'cro'.
//   RR-c  the in-process delegation relay dispatches a Researcher
//         sub-delegation to cro (Gate 2 directive #7 delegates CTO →
//         Researcher through this path).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-researcher-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

const { DELEGATION_TARGETS, CHANNEL_IDS } = require('../../config');
const MANAGEMENT = CHANNEL_IDS.management;

function fakeClient(messagesByChannel) {
  return {
    conversations: {
      history: jest.fn(async ({ channel }) => ({ messages: (messagesByChannel[channel] || []).slice() })),
      replies: jest.fn(async () => ({ messages: [] })),
    },
    chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000001' })) },
  };
}

describe('Gate 2 finding — Researcher routing', () => {
  test('RR-a: resolver maps Researcher to cro', () => {
    const { resolveAgentId, DEFAULT_AGENT_IDS } = require('../directiveScan');
    expect(resolveAgentId('Researcher', DEFAULT_AGENT_IDS)).toBe('cro');
    expect(DELEGATION_TARGETS.researcher).toBe('cro');
  });

  test('RR-b: a Researcher directive is registered in intake as cro', async () => {
    const scanMod = require('../directiveScan');
    const { createIntakeStore } = require('../directiveIntake');
    const msg = { ts: '1796100000.000300', text: '[from: CEO → Researcher] fetch the site and summarize it' };
    const client = fakeClient({ [MANAGEMENT]: [msg] });
    const intake = createIntakeStore(fs.mkdtempSync(path.join(os.tmpdir(), 'macf-researcher-intake-')));
    const scanner = scanMod.createDirectiveScanner({ client, intake, channels: [MANAGEMENT] });
    const state = {};
    const summary = await scanner.scanAll(state);
    expect(summary.registered).toBe(1);
    const rec = await intake.get(`${MANAGEMENT}:${msg.ts}`);
    expect(rec).toBeTruthy();
    expect(rec.agentId).toBe('cro');
  });

  test('RR-c: delegation relay dispatches Researcher to cro', async () => {
    const delegation = require('../../utils/delegation');
    const handleDelegation = jest.fn(async () => 'research done');
    delegation.init({ cro: { handleDelegation } }, DELEGATION_TARGETS);
    const results = await delegation.relay('[from: CEO → Researcher] confirm the site title', 'ceo', new Set(), MANAGEMENT);
    expect(handleDelegation).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(1);
    expect(results[0].agentId).toBe('cro');
  });
});
