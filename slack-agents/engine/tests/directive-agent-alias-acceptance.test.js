// directive-agent-alias-acceptance — Gate 2 diagnosis (mini-soak re-run
// 2026-11-27, official score 6/10): the instant no_result defect.
//
// Root cause (diagnosed 2026-11-28 from the staging poller log): the
// ROUTER is alias-aware but the AGENTS are not. DELEGATION_TARGETS maps
// 'researcher' -> cro and 'coo' -> execPM, so the poller routed
// "[from: CEO → Researcher] ..." (#6) and "[from: CEO → COO] ..." (#8)
// correctly — then each agent's handleDelegation re-matched the header
// against ONE hard-coded literal name ('CRO', 'Exec PM'), failed the
// match, and returned false in 0.0s with no model call and no tool
// execution. finalizeDelegation treats a falsy result as no_result, so
// both directives burned all 6 lifetime attempts on a deterministic
// failure that could never succeed on retry, and dead-lettered FINAL.
// The same defect hit directive #7's sub-delegation: utils/delegation's
// relay preserves the original target name in the message it passes to
// handleDelegation, so CTO → Researcher also returned false instantly;
// the CTO then fetched the page itself and credited the Researcher —
// the grounding failure that failed #7.
// The earlier routing suites (CR-*, RR-*) never caught this because
// they tested the scanner/relay layers with STUB handleDelegation
// functions — never the real agents' own header acceptance.
//
// Criteria:
//   AA-a  the shared agent-side header parser accepts every
//         DELEGATION_TARGETS alias for its own agent (table-driven
//         over the whole roster) and rejects targets that resolve to
//         a different agent or to no agent.
//   AA-b  cro's real handleDelegation does NOT instantly reject a
//         "[from: CEO → Researcher]" directive (the #6 shape): with
//         the model layer mocked it completes with a result object.
//   AA-c  execPM's real handleDelegation does NOT instantly reject a
//         "[from: CEO → COO]" directive (the #8 shape): with the
//         model layer mocked it completes with a result object.
//   AA-d  a directive addressed to a DIFFERENT agent still returns
//         false from cro/execPM (acceptance is alias-aware, not
//         accept-everything).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-alias-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../../utils/anthropic', () => ({
  generateReport: jest.fn(async () => 'report text'),
  generateProactivePost: jest.fn(async () => 'post text'),
  generateWithTools: jest.fn(async () => ({
    response: 'work done', toolResults: [], toolsUsed: 0, ok: true, errorClass: null,
  })),
}));
jest.mock('../../utils/search', () => ({
  search: jest.fn(async () => []),
  browse: jest.fn(async () => ''),
  formatResults: jest.fn(() => ''),
}));
jest.mock('../../utils/delegation', () => ({
  relay: jest.fn(async () => []),
  stripDelegations: jest.fn((t) => t),
  delegationFailure: jest.fn(({ agentId }) => ({ completed: false, agentId, error: 'delegation failed' })),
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

const { DELEGATION_TARGETS } = require('../../config');
const AGENT_IDS = ['execPM', 'cmo', 'cco', 'cfo', 'cro', 'cto', 'cuxo', 'jobcoach', 'lawyer', 'facebook', 'hr'];

// Human-readable spelling for a normalized DELEGATION_TARGETS key:
// enough for the header parser, which normalizes the same way the
// router does (lowercase, spaces/hyphens stripped).
function spellingFor(key) {
  return key.replace(/([a-z])([A-Z])/g, '$1 $2');
}

describe('Gate 2 diagnosis — agents accept the aliases the router routes to them', () => {
  test('AA-a: shared parser accepts every routed alias for its own agent, rejects others', () => {
    const { parseDelegationForAgent } = require('../../utils/delegationHeader');
    for (const [key, agentId] of Object.entries(DELEGATION_TARGETS)) {
      if (!AGENT_IDS.includes(agentId)) continue;
      const text = `[from: CEO → ${spellingFor(key)}] do the work`;
      const parsed = parseDelegationForAgent(text, agentId);
      expect(parsed).toBeTruthy();
      expect(parsed.from).toBe('CEO');
      expect(parsed.request).toBe('do the work');
      // A different agent must NOT accept this header.
      const other = AGENT_IDS.find((id) => id !== agentId);
      expect(parseDelegationForAgent(text, other)).toBeNull();
    }
    expect(parseDelegationForAgent('[from: CEO → Wizard] do magic', 'cro')).toBeNull();
    expect(parseDelegationForAgent('no header at all', 'cro')).toBeNull();
  });

  test('AA-b: cro handleDelegation accepts a Researcher directive (soak #6 shape)', async () => {
    const cro = require('../../agents/cro');
    const result = await cro.handleDelegation('[from: CEO → Researcher] Fetch https://spokbot.org and write a three-point summary', new Set(), 'C0CKKR56MB6', '1795833294.211709');
    expect(result).not.toBe(false);
    expect(result).toBeTruthy();
    expect(result.completed).toBe(true);
    expect(result.agentId).toBe('cro');
  });

  test('AA-c: execPM handleDelegation accepts a COO directive (soak #8 shape)', async () => {
    const execPM = require('../../agents/execPM');
    const result = await execPM.handleDelegation('[from: CEO → COO] Post a brief standup of current team status', new Set(), 'C0ASH4TF604', '1795835000.000100');
    expect(result).not.toBe(false);
    expect(result).toBeTruthy();
    expect(result.agentId).toBe('execPM');
  });

  test('AA-d: cro and execPM still return false for directives addressed to other agents', async () => {
    const cro = require('../../agents/cro');
    const execPM = require('../../agents/execPM');
    await expect(cro.handleDelegation('[from: CEO → CTO] fix the server', new Set(), 'C1', '1.1')).resolves.toBe(false);
    await expect(execPM.handleDelegation('[from: CEO → Researcher] fetch the site', new Set(), 'C1', '1.1')).resolves.toBe(false);
  });
});
