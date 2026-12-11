'use strict';
// US-180 / US-FW-100 (part 2) — execPM passes synthesisOnly:true to
// its generation exactly when its US-176 counted pre-generation
// sub-work is positive. RED until agents/execPM.js passes the flag.
// Harness mirrors the US-177 live-shape suite (generation mocked,
// calls captured).

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'synthesis-only-execpm-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

global.__gwtCalls = [];
global.__gwtResult = {
  response: 'work done', toolResults: [], toolsUsed: 0, ok: true, errorClass: null,
};

jest.mock('../../utils/anthropic', () => ({
  generateReport: jest.fn(async () => 'report text'),
  generateProactivePost: jest.fn(async () => 'post text'),
  generateWithTools: jest.fn(async (args) => {
    global.__gwtCalls.push(args);
    return global.__gwtResult;
  }),
}));
jest.mock('../../utils/search', () => ({
  search: jest.fn(async () => []),
  browse: jest.fn(async () => ''),
  formatResults: jest.fn(() => ''),
}));
const CMO_SUB = {
  agentId: 'cmo',
  result: {
    completed: true,
    response: '[from: CMO → Exec PM] Wrote the line.',
    toolResults: [{ tool: 'fileWrite', result: { ok: true } }],
  },
};
jest.mock('../../utils/delegation', () => ({
  relay: jest.fn(async (text) => (String(text).includes('CMO') ? [CMO_SUB] : [])),
  stripDelegations: jest.fn((t) => t),
  delegationFailure: jest.fn(({ agentId, errorClass }) => ({ completed: false, ok: false, agentId, errorClass, response: null, subResults: [] })),
}));
jest.mock('../../utils/vikunja', () => ({
  getTask: jest.fn(async () => null),
  updateTask: jest.fn(async () => {}),
}));
jest.mock('../../utils/gofundme', () => ({ fetchDonationTotal: jest.fn(async () => 0) }));
jest.mock('../../utils/github', () => ({
  getLatestCommit: jest.fn(async () => null),
  getRecentlyMergedPRs: jest.fn(async () => []),
}));
jest.mock('../../engine/mcpClient', () => ({
  invokeTool: jest.fn(async () => null),
  listTools: jest.fn(() => []),
}));

const execPM = require('../../agents/execPM');

beforeEach(() => { global.__gwtCalls = []; });
afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

describe('US-180 execPM synthesisOnly flag', () => {
  test('SO-c banked sub-work → synthesisOnly:true with the positive count', async () => {
    const res = await execPM.handleDelegation('[from: CEO → Exec PM] Have the CMO write the exact line into slice2/us180-probe.txt, then confirm here in this thread.', new Set(), 'C123', '111.222');
    expect(res && res.completed).toBe(true);
    expect(global.__gwtCalls.length).toBe(1);
    const call = global.__gwtCalls[0];
    expect(call.orchestrationEvidenceCount).toBe(1);
    expect(call.synthesisOnly).toBe(true);
  });

  test('SO-d no sub-work → no synthesisOnly (guard)', async () => {
    const res = await execPM.handleDelegation('[from: CEO → COO] Post a brief standup for the team.', new Set(), 'C123', '111.222');
    expect(res && res.completed).toBe(true);
    expect(global.__gwtCalls.length).toBe(1);
    const call = global.__gwtCalls[0];
    expect(call.orchestrationEvidenceCount || 0).toBe(0);
    expect(call.synthesisOnly).toBeFalsy();
  });
});
