// reply-grounding.test.js — Phase 4 (US-FW-041): reply grounding.
//
// The Phase 3 battery produced two claim/receipt gaps: battery B's
// reply asserted "Verified by reading the file back" over a run
// whose receipts hold webFetch + fileWrite and NO fileRead, and
// battery C confabulated status content. Completion bookkeeping
// already reads the receipt ledger; reply drafting never did.
//
// The contract pinned here:
//  - utils/replyGrounding.js checkReplyGrounding flags action
//    claims (read back / verified by reading -> fileRead; wrote /
//    saved -> fileWrite; fetched -> webFetch; listed -> fileList;
//    posted -> a post-family receipt) that have no matching
//    status:'ok' receipt in the run's receipt set.
//  - Receipted claims pass untouched (the battery A shape).
//  - buildGroundedFallback builds a completion line ONLY from
//    successful receipts (tool + artifact refs); a run with no
//    successful receipts gets a line that says so plainly.
//  - finalizeDelegation (engine/directiveFinalize.js) applies the
//    check before posting: one regeneration via the injected
//    regenerator; a grounded rewrite is posted; a still-ungrounded
//    rewrite — or a throwing regenerator — lands on the fallback
//    line instead. The directive still completes either way.
//  - MACF_REPLY_GROUNDING=off restores the pre-grounding behavior.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-grounding-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;
delete process.env.MACF_REPLY_GROUNDING;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

function impl(rel, name) {
  try { return require(rel); }
  catch (e) { throw new Error(`missing implementation ${name}: ${e.message}`); }
}

const grounding = impl('../../utils/replyGrounding', 'utils/replyGrounding.js');
const { checkReplyGrounding, buildGroundedFallback } = grounding;
const finalize = impl('../directiveFinalize', 'engine/directiveFinalize.js');
const { issueReceipt } = impl('../receipts', 'engine/receipts.js');
const agentTools = impl('../../utils/agentTools', 'utils/agentTools.js');

const CH = 'C0CKARA4JSH';
const ENGINE_DIR = path.join(__dirname, '..');
const HEALTH_PATH = path.join(ENGINE_DIR, '..', '.state', '.agent-health.json');
const VERIFY_PATH = path.join(ENGINE_DIR, '..', '.state', '.directive-verify-state.json');
const SANDBOX_FILE = path.join(agentTools.SANDBOX, 'slice2', 'battery-b.txt');

function snapshot(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } }
function restore(p, content) {
  try { if (content === null) fs.unlinkSync(p); else fs.writeFileSync(p, content); } catch { /* ignore */ }
}
let healthSnap, verifySnap;
beforeAll(() => {
  healthSnap = snapshot(HEALTH_PATH); verifySnap = snapshot(VERIFY_PATH);
  // The integration directive names slice2/battery-b.txt, which the
  // postcondition gate verifies against the agent sandbox.
  fs.mkdirSync(path.dirname(SANDBOX_FILE), { recursive: true });
  fs.writeFileSync(SANDBOX_FILE, 'three points summary\n');
});
afterAll(() => {
  restore(HEALTH_PATH, healthSnap); restore(VERIFY_PATH, verifySnap);
  try { fs.unlinkSync(SANDBOX_FILE); } catch { /* ignore */ }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
  delete process.env.MACF_REPLY_GROUNDING;
});

function fakeClient() {
  const posted = [];
  let lastPostedTs = null;
  return {
    posted,
    conversations: {
      history: jest.fn(async () => ({ messages: lastPostedTs ? [{ ts: lastPostedTs }] : [] })),
      replies: jest.fn(async () => ({ messages: lastPostedTs ? [{ ts: lastPostedTs }] : [] })),
    },
    chat: {
      postMessage: jest.fn(async (params) => {
        lastPostedTs = `1795285000.${String(posted.length + 1).padStart(6, '0')}`;
        posted.push(params);
        return { ts: lastPostedTs };
      }),
    },
  };
}

const R = (tool, extra = {}) => ({ receiptId: 'rcpt_x', ts: new Date().toISOString(), agentId: 'cto', tool, status: 'ok', artifacts: [], ...extra });

describe('replyGrounding — the checker', () => {
  test('battery B shape: an unreceipted read-back claim is caught', () => {
    const receipts = [
      R('webFetch'),
      R('fileWrite', { artifacts: [{ kind: 'file', ref: '/sandbox/slice2/battery-b.txt' }] }),
    ];
    const reply = 'Fetched https://spokbot.org and saved the summary to slice2/battery-b.txt. Verified by reading the file back: the three points are on the page.';
    const { ok, violations } = checkReplyGrounding(reply, receipts);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toEqual(['fileRead']);
  });

  test('battery A shape: receipted claims pass untouched', () => {
    const receipts = [
      R('fileWrite', { artifacts: [{ kind: 'file', ref: '/sandbox/slice2/battery-a.txt' }] }),
      R('fileRead'),
    ];
    const reply = 'Wrote the specified line to `slice2/battery-a.txt` and verified its contents. The file exists with the exact text requested. No blockers identified.';
    const { ok, violations } = checkReplyGrounding(reply, receipts);
    expect(ok).toBe(true);
    expect(violations).toEqual([]);
  });

  test('a claim backed only by a FAILED receipt is still a violation', () => {
    const receipts = [{ ...R('fileRead'), status: 'error' }];
    const { ok, violations } = checkReplyGrounding('I read it back and it looks right.', receipts);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toEqual(['fileRead']);
  });

  test('a reply with no action claims needs no receipts', () => {
    const { ok } = checkReplyGrounding('The staging path looks healthy; two runs are still in flight.', []);
    expect(ok).toBe(true);
  });
});

describe('replyGrounding — the fallback line', () => {
  test('built only from successful receipts, with artifact refs', () => {
    const line = buildGroundedFallback([
      R('webFetch'),
      R('fileWrite', { artifacts: [{ kind: 'file', ref: '/sandbox/slice2/battery-b.txt' }] }),
      { ...R('fileRead'), status: 'error' },
    ]);
    expect(line).toContain('fileWrite');
    expect(line).toContain('/sandbox/slice2/battery-b.txt');
    expect(line).toContain('webFetch');
    expect(line).not.toContain('fileRead');
    expect(line.toLowerCase()).not.toContain('verified');
  });

  test('a run with no successful receipts gets a line that says so', () => {
    const line = buildGroundedFallback([]);
    expect(line).toContain('No tool executions were recorded');
  });
});

describe('replyGrounding — finalize integration', () => {
  const DIRECTIVE = '[from: CEO → CTO] Fetch https://spokbot.org, save a three-point summary to slice2/battery-b.txt, and confirm what you did.';
  const UNGROUNDED_REPLY = '[from: CTO → CEO] Fetched https://spokbot.org and saved the summary to slice2/battery-b.txt. Verified by reading the file back.';

  function seedReceipts() {
    issueReceipt({ agentId: 'cto', tool: 'webFetch', args: { url: 'https://spokbot.org' }, result: { ok: true } });
    issueReceipt({
      agentId: 'cto', tool: 'fileWrite',
      args: { path: 'slice2/battery-b.txt', content: 'three points summary' },
      result: { ok: true, path: SANDBOX_FILE, size: 21 },
    });
  }

  function makeItem() {
    const msgTs = (Date.now() / 1000 - 30).toFixed(6);
    return { channel: CH, m: { ts: msgTs }, text: DIRECTIVE, msgTs, agentId: 'cto' };
  }

  test('a grounded regeneration is posted instead of the ungrounded reply', async () => {
    seedReceipts();
    const regen = jest.fn(async () => '[from: CTO → CEO] Fetched https://spokbot.org and saved the summary to slice2/battery-b.txt.');
    finalize.init({ getAgent: () => ({ handleDelegation: async () => ({}) }), agentIds: ['cto'], regenerateReply: regen });
    const client = fakeClient();
    const item = makeItem();
    const processed = await finalize.finalizeDelegation(client, {}, item, { response: UNGROUNDED_REPLY, threadTs: item.m.ts });
    expect(processed).toBe(1);
    expect(regen).toHaveBeenCalledTimes(1);
    expect(client.posted).toHaveLength(1);
    expect(client.posted[0].text).toContain('saved the summary');
    expect(client.posted[0].text).not.toContain('reading the file back');
  });

  test('a still-ungrounded regeneration lands on the factual fallback line', async () => {
    seedReceipts();
    const regen = jest.fn(async () => '[from: CTO → CEO] Done — and I read it back to be sure.');
    finalize.init({ getAgent: () => ({ handleDelegation: async () => ({}) }), agentIds: ['cto'], regenerateReply: regen });
    const client = fakeClient();
    const item = makeItem();
    const processed = await finalize.finalizeDelegation(client, {}, item, { response: UNGROUNDED_REPLY, threadTs: item.m.ts });
    expect(processed).toBe(1);
    expect(client.posted).toHaveLength(1);
    expect(client.posted[0].text).toContain('fileWrite');
    expect(client.posted[0].text).not.toContain('read it back');
  });

  test('a throwing regenerator also lands on the fallback line', async () => {
    seedReceipts();
    const regen = jest.fn(async () => { throw new Error('model down'); });
    finalize.init({ getAgent: () => ({ handleDelegation: async () => ({}) }), agentIds: ['cto'], regenerateReply: regen });
    const client = fakeClient();
    const item = makeItem();
    const processed = await finalize.finalizeDelegation(client, {}, item, { response: UNGROUNDED_REPLY, threadTs: item.m.ts });
    expect(processed).toBe(1);
    expect(client.posted[0].text).toContain('fileWrite');
    expect(client.posted[0].text).not.toContain('reading the file back');
  });

  test('MACF_REPLY_GROUNDING=off posts the original reply verbatim', async () => {
    seedReceipts();
    process.env.MACF_REPLY_GROUNDING = 'off';
    try {
      const regen = jest.fn(async () => 'should not be called');
      finalize.init({ getAgent: () => ({ handleDelegation: async () => ({}) }), agentIds: ['cto'], regenerateReply: regen });
      const client = fakeClient();
      const item = makeItem();
      const processed = await finalize.finalizeDelegation(client, {}, item, { response: UNGROUNDED_REPLY, threadTs: item.m.ts });
      expect(processed).toBe(1);
      expect(regen).not.toHaveBeenCalled();
      expect(client.posted[0].text).toContain('Verified by reading the file back');
    } finally {
      delete process.env.MACF_REPLY_GROUNDING;
    }
  });

  test('a fully receipted reply posts untouched and never calls the regenerator', async () => {
    issueReceipt({
      agentId: 'cfo', tool: 'fileWrite',
      args: { path: 'memo.txt', content: 'one line' },
      result: { ok: true, path: path.join(agentTools.SANDBOX, 'memo.txt'), size: 8 },
    });
    issueReceipt({ agentId: 'cfo', tool: 'fileRead', args: { path: 'memo.txt' }, result: { ok: true, content: 'one line' } });
    const regen = jest.fn(async () => 'should not be called');
    finalize.init({ getAgent: () => ({ handleDelegation: async () => ({}) }), agentIds: ['cfo'], regenerateReply: regen });
    const client = fakeClient();
    const msgTs = (Date.now() / 1000 - 30).toFixed(6);
    const item = { channel: CH, m: { ts: msgTs }, text: '[from: CEO → CFO] Write the one-line memo and confirm it in your reply.', msgTs, agentId: 'cfo' };
    const reply = '[from: CFO → CEO] Wrote the memo file and verified its contents — the one line is in place.';
    const processed = await finalize.finalizeDelegation(client, {}, item, { response: reply, threadTs: msgTs });
    expect(processed).toBe(1);
    expect(regen).not.toHaveBeenCalled();
    expect(client.posted[0].text).toContain('Wrote the memo file and verified its contents');
  });
});
