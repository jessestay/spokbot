'use strict';
// US-177 / US-FW-097 — the US-176 orchestration mechanism must work on
// the shapes real handlers actually return. RED until (a) completed
// agent results carry their generation's structured toolResults, and
// (b) execPM's generation context carries a synthesis instruction
// (already executed / do not re-execute) when counted sub-work > 0.
//
// Diagnosis (2026-12-09, 15:20 driver run): US-176's suite passed on
// synthetic toolResults-bearing sub-results, but NO agent handler
// returns toolResults in its result — only a prose evidence string —
// so countSubResultEvidence counts 0 on every real sub-result. And
// in the US-176 probe the parent's context was the original
// imperative request with no synthesis instruction, so the parent
// executed the delegated fileWrite itself.
const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-live-shape-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

global.__gwtCalls = [];
global.__gwtResult = {
  response: 'work done', toolResults: [{ tool: 'fileWrite', result: { ok: true } }], toolsUsed: 1, ok: true, errorClass: null,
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

const { countSubResultEvidence } = require('../../utils/orchestrationEvidence');
const cmo = require('../../agents/cmo');
const execPM = require('../../agents/execPM');

beforeEach(() => { global.__gwtCalls = []; });

describe('US-177 sub-result live shape', () => {
  test('LS-a a completed cmo result carries its structured toolResults', async () => {
    const res = await cmo.handleDelegation('[from: Exec PM → CMO] Write the exact line into slice2/us176-probe.txt', new Set(['execPM']), 'C123', '111.222');
    expect(res && res.completed).toBe(true);
    expect(Array.isArray(res.toolResults)).toBe(true);
    expect(res.toolResults).toEqual([{ tool: 'fileWrite', result: { ok: true } }]);
  });

  test('LS-b the parent counter counts a real handler sub-result', async () => {
    const res = await cmo.handleDelegation('[from: Exec PM → CMO] Write the exact line into slice2/us176-probe.txt', new Set(['execPM']), 'C123', '111.222');
    expect(countSubResultEvidence([{ agentId: 'cmo', result: res }])).toBe(1);
  });

  test('LS-e a failed cmo generation still returns the failure shape with no toolResults attached', async () => {
    const saved = global.__gwtResult;
    global.__gwtResult = { response: null, toolResults: [{ tool: 'fileWrite', result: { ok: true } }], toolsUsed: 1, ok: false, errorClass: 'no_result' };
    try {
      const res = await cmo.handleDelegation('[from: Exec PM → CMO] Write the exact line into slice2/us176-probe.txt', new Set(['execPM']), 'C123', '111.222');
      expect(res.completed).toBe(false);
      expect(res.toolResults).toBeUndefined();
    } finally { global.__gwtResult = saved; }
  });
});

describe('US-177 parent synthesis instruction', () => {
  test('LS-c execPM with banked sub-work passes a positive count AND a do-not-re-execute context', async () => {
    const res = await execPM.handleDelegation('[from: CEO → Exec PM] Have the CMO write the exact line into slice2/us176-probe.txt, then confirm here in this thread.', new Set(), 'C123', '111.222');
    expect(res && res.completed).toBe(true);
    expect(global.__gwtCalls.length).toBe(1);
    const call = global.__gwtCalls[0];
    expect(call.orchestrationEvidenceCount).toBe(1);
    expect(call.context).toMatch(/already been executed/i);
    expect(call.context).toMatch(/do not re-execute/i);
  });

  test('LS-d execPM with no sub-work passes zero and no synthesis instruction', async () => {
    const res = await execPM.handleDelegation('[from: CEO → COO] Post a brief standup for the team.', new Set(), 'C123', '111.222');
    expect(res && res.completed).toBe(true);
    expect(global.__gwtCalls.length).toBe(1);
    const call = global.__gwtCalls[0];
    expect(call.orchestrationEvidenceCount || 0).toBe(0);
    expect(call.context).not.toMatch(/do not re-execute/i);
  });
});
