// directive-coo-routing — Gate 1 Fix 2 (mini-soak 2026-11-21, 4/10):
// "COO routing zero-trace failure."
//
// Root cause (diagnosed 2026-11-25): there is no COO agent in the roster,
// and DELEGATION_TARGETS (config.js) had NO entry for 'coo' /
// 'chiefoperatingofficer' at all. A directive addressed "[from: CEO → COO]"
// therefore resolved to no agent in every intake path:
//   - engine/directiveScan.js: logged one console line, advanced the
//     watermark, and left NO durable record (no intake registration, no
//     dead-letter entry, no health count) — the directive vanished.
//   - engine/directivePoll.js (fallback): same skip-and-advance pattern.
//   - utils/delegation.js (in-process relay): "Unknown target — skipping".
// The operations role in this roster IS execPM (Executive PM / Scrum
// Master — board throughput, triage, coordination), so COO resolves to
// execPM, the same way "Executive Secretary" and "Executive PM" already do.
//
// Criteria:
//   CR-a  the shared resolver maps every COO spelling (COO, Chief
//         Operating Officer, Chief Operations Officer, Operations) to
//         execPM — one fix in DELEGATION_TARGETS covers all three paths.
//   CR-b  a [from: CEO → COO] directive scanned by the engine scanner is
//         registered in the durable intake with agentId 'execPM' and the
//         channel watermark advances exactly to it.
//   CR-c  a directive to a genuinely unknown target no longer vanishes:
//         the scanner leaves a durable dead-letter trace
//         (reason 'unknown_target', naming the target), counts it in the
//         scan summary, registers nothing, and still advances the
//         watermark (the trace, not a rescan loop, is the record).
//   CR-d  the in-process delegation relay dispatches a COO sub-delegation
//         to execPM's handleDelegation instead of "Unknown target".
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-coo-'));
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

function freshScanner(client) {
  const scanMod = require('../directiveScan');
  const { createIntakeStore } = require('../directiveIntake');
  const intakeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-coo-intake-'));
  const intake = createIntakeStore(intakeDir);
  const scanner = scanMod.createDirectiveScanner({ client, intake, channels: [MANAGEMENT] });
  return { scanMod, intake, scanner };
}

describe('Gate 1 Fix 2 — COO routing', () => {
  test('CR-a: resolver maps COO spellings to execPM', () => {
    const { resolveAgentId } = require('../directiveScan');
    const ids = require('../directiveScan').DEFAULT_AGENT_IDS;
    expect(resolveAgentId('COO', ids)).toBe('execPM');
    expect(resolveAgentId('Chief Operating Officer', ids)).toBe('execPM');
    expect(resolveAgentId('Chief Operations Officer', ids)).toBe('execPM');
    expect(resolveAgentId('Operations', ids)).toBe('execPM');
    // The raw table carries the keys the normalizers look up
    // (lowercased, spaces/hyphens stripped).
    expect(DELEGATION_TARGETS.coo).toBe('execPM');
    expect(DELEGATION_TARGETS.chiefoperatingofficer).toBe('execPM');
  });

  test('CR-b: a COO directive is registered in intake as execPM', async () => {
    const msg = { ts: '1796100000.000100', text: '[from: CEO → COO] coordinate the launch checklist and report status' };
    const client = fakeClient({ [MANAGEMENT]: [msg] });
    const { intake, scanner } = freshScanner(client);
    const state = {};
    const summary = await scanner.scanAll(state);
    expect(summary.registered).toBe(1);
    expect(state[MANAGEMENT]).toBe(msg.ts);
    const rec = await intake.get(`${MANAGEMENT}:${msg.ts}`);
    expect(rec).toBeTruthy();
    expect(rec.agentId).toBe('execPM');
  });

  test('CR-c: an unknown target leaves a durable unknown_target dead-letter trace', async () => {
    const msg = { ts: '1796100000.000200', text: '[from: CEO → Wizard] do a magic trick' };
    const client = fakeClient({ [MANAGEMENT]: [msg] });
    const { intake, scanner } = freshScanner(client);
    const state = {};
    const summary = await scanner.scanAll(state);
    expect(summary.registered).toBe(0);
    expect(summary.deadLettered).toBe(1);
    expect(await intake.get(`${MANAGEMENT}:${msg.ts}`)).toBeFalsy();
    expect(Array.isArray(state._deadLetter)).toBe(true);
    const entry = state._deadLetter.find(e => e.channel === MANAGEMENT && e.ts === msg.ts);
    expect(entry).toBeTruthy();
    expect(entry.reason).toBe('unknown_target');
    expect(entry.target).toBe('Wizard');
    expect(entry.agentId).toBeNull();
    // No requeue fields: an unroutable directive must not resurrect as a
    // directive on the dead-letter drain (same rule as unparseable_header).
    expect(entry.requeueAt).toBeUndefined();
    // Watermark advances — the durable trace is the record, not a rescan.
    expect(state[MANAGEMENT]).toBe(msg.ts);
  });

  test('CR-d: delegation relay dispatches COO to execPM', async () => {
    const delegation = require('../../utils/delegation');
    const handleDelegation = jest.fn(async () => 'ops done');
    delegation.init({ execPM: { handleDelegation } }, DELEGATION_TARGETS);
    const results = await delegation.relay('[from: CEO → COO] coordinate the launch checklist', 'ceo', new Set(), MANAGEMENT);
    expect(handleDelegation).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(1);
    expect(results[0].agentId).toBe('execPM');
    expect(results[0].result).toBe('ops done');
  });
});
