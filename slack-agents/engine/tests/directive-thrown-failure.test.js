// directive-thrown-failure.test.js — US-FW-072 / US-152 (Gate 3,
// R-CEO-1 scoring, 2026-12-02): a THROWN delegation failure must be a
// failure, never a validated completion.
//
// R-CEO-1's terminal reply was execPM's catch-block prose —
// "[execPM] Delegation received from Human, but response generation
// failed (litellm: desktop gateway unreachable…). The directive is
// logged; will retry on next tick." — posted by finalizeDelegation as
// a validated reply, with the claim marked completed and NO retry
// queued. The returned-failure path (genOk === false) was already
// protected by the shared delegationFailure contract; the throw path
// bypassed it because the hand-rolled catch result carried
// completed:false alongside a non-empty response string and an
// evidence string, and finalize never checked completed/ok.
//
// Criteria:
//   TF-a  poller shape: completed:false + failure-text response +
//         evidence string -> NOT posted, claim NOT completed, retry
//         failure recorded (retry counter + pending retry).
//   TF-b  workflow shape: the nested step result's completed:false
//         is judged the same way (effective result).
//   TF-c  ok:false with no completed flag is a failure too.
//   TF-d  a thrown failure on the final lifetime attempt dead-letters
//         FINAL and posts the visible failure notice — the failure
//         text itself is never posted.
//   TF-e  an explicit roadblock result keeps its existing handling
//         (it is a capability-escalation signal, not a generation
//         failure): it is NOT recorded under the thrown-failure
//         reason.
//   TF-f  execPM's real handleDelegation, with the model layer
//         throwing, returns the shared delegationFailure contract:
//         completed:false, ok:false, response:null, no retry promise.
//   TF-g  guard: a normal completed result still finalizes + posts.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-thrown-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

// The execPM half (TF-f): the model layer throws, like the staging
// gateway failure in R-CEO-1. The delegation mock mirrors the REAL
// delegationFailure contract shape (utils/delegation.js).
jest.mock('../../utils/anthropic', () => ({
  generateReport: jest.fn(async () => 'report text'),
  generateProactivePost: jest.fn(async () => 'post text'),
  generateWithTools: jest.fn(async () => { throw new Error('litellm: desktop gateway unreachable and no OPENROUTER_API_KEY on VM'); }),
  findUnexecutedCallSyntax: jest.fn(() => null),
}));
jest.mock('../../utils/search', () => ({
  search: jest.fn(async () => []),
  browse: jest.fn(async () => ''),
  formatResults: jest.fn(() => ''),
}));
jest.mock('../../utils/delegation', () => ({
  relay: jest.fn(async () => []),
  stripDelegations: jest.fn((t) => t),
  isGarbledOutput: jest.fn(() => false),
  sanitizeForSlack: jest.fn((t) => t),
  delegationFailure: jest.fn(({ errorClass, agentId, threadTs = null, channel = null }) => ({
    completed: false,
    ok: false,
    errorClass: errorClass || 'no_result',
    response: null,
    threadTs,
    channel,
    subResults: [],
    evidence: `Run failed (${errorClass || 'no_result'}): no deliverable produced`,
    agentId,
    timestamp: new Date().toISOString(),
  })),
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

const HEALTH_PATH = path.join(__dirname, '..', '..', '.state', '.agent-health.json');
let priorHealth = null;
beforeAll(() => { try { priorHealth = fs.readFileSync(HEALTH_PATH, 'utf8'); } catch {} });
afterAll(() => {
  try {
    if (priorHealth === null) fs.unlinkSync(HEALTH_PATH);
    else fs.writeFileSync(HEALTH_PATH, priorHealth);
  } catch {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
});

const finalize = require('../directiveFinalize');
const fakeAgent = { handleDelegation: jest.fn(async () => ({})), init: jest.fn() };
beforeAll(() => { finalize.init({ getAgent: () => fakeAgent, agentIds: ['execPM'] }); });

const CHANNEL = 'C0CKARA4JSH';
function makeClient() {
  const posts = [];
  return {
    posts,
    chat: { postMessage: async (params) => { posts.push(params); return { ts: '1796200099.000001' }; } },
    conversations: {
      replies: async () => ({ messages: [{ ts: '1796200099.000001' }] }),
      history: async () => ({ messages: [{ ts: '1796200099.000001' }] }),
    },
  };
}
const item = (over = {}) => ({
  channel: CHANNEL,
  m: { ts: '1796163772.695449' },
  text: '[from: CEO → Exec PM] Give me a briefing on the current status of the gates',
  msgTs: 1796163772.695449,
  agentId: 'execPM',
  ...over,
});
const THROWN_TEXT = '[execPM] Delegation received from Human, but response generation failed (litellm: desktop gateway unreachable and no OPENROUTER_API_KEY on VM — cannot fail over). The directive is logged; will retry on next tick.';
const thrownResult = (over = {}) => ({
  completed: false,
  response: THROWN_TEXT,
  threadTs: '1796163772.695449',
  channel: CHANNEL,
  subResults: [],
  agentId: 'execPM',
  evidence: 'LLM failure: litellm: desktop gateway unreachable',
  timestamp: new Date().toISOString(),
  ...over,
});
const claimStatus = (state, it) => {
  const c = (state._claims || {})[`${it.channel}:${it.m.ts}`];
  return c && c.status;
};

describe('US-FW-072: thrown delegation failures in finalizeDelegation', () => {
  test('TF-a: completed:false with failure text is not posted and not completed; a retry is recorded', async () => {
    const client = makeClient();
    const it0 = item();
    const state = { _claims: { [`${CHANNEL}:${it0.m.ts}`]: { status: 'claimed', claimedAt: Date.now(), agentId: 'execPM' } } };
    const it = it0;
    const processed = await finalize.finalizeDelegation(client, state, it, thrownResult());
    expect(processed).toBe(0);
    expect(client.posts).toHaveLength(0);
    expect(claimStatus(state, it)).not.toBe('completed');
    expect(state._retries[`${CHANNEL}:${it.m.ts}`]).toBe(1);
    expect(state._pendingRetry).toHaveLength(1);
  });

  test('TF-b: workflow-nested completed:false is judged on the effective result', async () => {
    const client = makeClient();
    const state = {};
    const it = item({ m: { ts: '1796163773.000001' }, msgTs: 1796163773.000001 });
    const result = { 'execute-directive': thrownResult() };
    const processed = await finalize.finalizeDelegation(client, state, it, result);
    expect(processed).toBe(0);
    expect(client.posts).toHaveLength(0);
    expect(claimStatus(state, it)).not.toBe('completed');
    expect(state._retries[`${CHANNEL}:${it.m.ts}`]).toBe(1);
  });

  test('TF-c: ok:false with no completed flag is a failure', async () => {
    const client = makeClient();
    const state = {};
    const it = item({ m: { ts: '1796163774.000001' }, msgTs: 1796163774.000001 });
    const result = thrownResult();
    delete result.completed;
    result.ok = false;
    const processed = await finalize.finalizeDelegation(client, state, it, result);
    expect(processed).toBe(0);
    expect(client.posts).toHaveLength(0);
    expect(state._retries[`${CHANNEL}:${it.m.ts}`]).toBe(1);
  });

  test('TF-d: thrown failure on the final attempt dead-letters FINAL and posts the notice, never the failure text', async () => {
    const client = makeClient();
    const state = {};
    const it = item({ attempts: 5, m: { ts: '1796163775.000001' }, msgTs: 1796163775.000001 });
    const processed = await finalize.finalizeDelegation(client, state, it, thrownResult());
    expect(processed).toBe(0);
    expect(state._deadLetter).toHaveLength(1);
    expect(state._deadLetter[0].final).toBe(true);
    expect(client.posts).toHaveLength(1);
    expect(client.posts[0].text).toMatch(/Directive failed/);
    expect(client.posts[0].text).not.toMatch(/will retry on next tick/);
    expect(client.posts[0].text).not.toMatch(/gateway unreachable/);
  });

  test('TF-e: an explicit roadblock result is not recorded under the thrown-failure reason', async () => {
    const client = makeClient();
    const state = {};
    const it = item({ attempts: 5, m: { ts: '1796163776.000001' }, msgTs: 1796163776.000001 });
    const result = {
      completed: false,
      roadblock: true,
      response: '[ROADBLOCK: Facebook Expert] NEED: Facebook API access | TRIED: none available | BLOCKED BY: no Facebook/Meta API integration in engine',
      agentId: 'execPM',
      timestamp: new Date().toISOString(),
    };
    await finalize.finalizeDelegation(client, state, it, result);
    const reasons = (state._deadLetter || []).map(e => e.reason);
    expect(reasons).not.toContain('no_result');
    expect(claimStatus(state, it)).not.toBe('completed');
  });

  test('TF-g: a normal completed result still finalizes and posts (guard)', async () => {
    const client = makeClient();
    const it = item({ m: { ts: '1796163777.000001' }, msgTs: 1796163777.000001 });
    const state = { _claims: { [`${CHANNEL}:${it.m.ts}`]: { status: 'claimed', claimedAt: Date.now(), agentId: 'execPM' } } };
    const result = {
      completed: true,
      response: '[from: Exec PM → CEO] Status briefing: Gate 1 is complete and Gate 3 is in progress, with the persona campaign under way and the role matrix next in line.',
      threadTs: it.m.ts,
      subResults: [],
      evidence: 'Coordination response (LLM report, no tools needed)',
      agentId: 'execPM',
    };
    const processed = await finalize.finalizeDelegation(client, state, it, result);
    expect(processed).toBe(1);
    expect(client.posts.length).toBeGreaterThanOrEqual(1);
    expect(claimStatus(state, it)).toBe('completed');
  });
});

describe('US-FW-072: execPM throw path returns the shared failure contract', () => {
  test('TF-f: execPM handleDelegation with a throwing model layer returns delegationFailure shape', async () => {
    const execPM = require('../../agents/execPM');
    const result = await execPM.handleDelegation('[from: CEO → COO] Post a brief standup of current team status', new Set(), CHANNEL, '1796163772.695449');
    expect(result).toBeTruthy();
    expect(result.completed).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.response).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/will retry on next tick/);
  });
});
