// directive-delegation-grounding.test.js — Gate 2 re-run #7 defect.
//
// Mini-soak re-run #7 (2026-11-28, scored 9/10): the CTO reply said
// "The Researcher confirmed the title of spokbot.org as …" but the
// execution window held exactly ONE tool execution — the CTO's own
// webFetch — and no cro sub-execution or delegation return at all.
// Two structural causes:
//  (a) an agent writes its reply BEFORE relay() runs any
//      sub-delegation named in that reply, so a claim about a
//      sub-agent's result can never be true at writing time unless
//      the delegation actually returned and is on record;
//  (b) the reply-grounding check (utils/replyGrounding.js) judged
//      only tool receipts for the replying agent — finalize never
//      passed the run's subResults to it, so a claimed delegation
//      return with no delegation behind it passed untouched.
//
// Contract pinned here:
//  DG-a an attribution claim ("The Researcher confirmed …") with
//       only the author's own tool receipts is a 'delegation'
//       violation.
//  DG-b the same claim passes when a COMPLETED sub-delegation from
//       that agent (cro) is on record for the run.
//  DG-c a completed sub-delegation from a DIFFERENT agent does not
//       back the claim.
//  DG-d a failed / empty sub-delegation result does not back it.
//  DG-e a reply with no attribution claim is untouched by this
//       family (own-work claims keep their existing rules).
//  DG-f finalize-level: groundReplyText with no delegation on
//       record and a regenerator that repeats the claim falls back
//       to the factual line (the claim never posts).
//  DG-g finalize-level: groundReplyText with a completed cro
//       sub-result on record returns the original reply untouched.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-delgnd-'));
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

const { checkReplyGrounding } = impl('../../utils/replyGrounding', 'utils/replyGrounding.js');
const finalize = impl('../directiveFinalize', 'engine/directiveFinalize.js');

const R = (tool, extra = {}) => ({ receiptId: 'rcpt_x', ts: new Date().toISOString(), agentId: 'cto', tool, status: 'ok', artifacts: [], ...extra });
const CLAIM = 'The Researcher confirmed the title of spokbot.org as "Spokbot — the open-source verification crew". I fetched the page to double-check.';

describe('delegation grounding — the checker', () => {
  test('DG-a: attribution claim with only own tool receipts is a delegation violation', () => {
    const { ok, violations } = checkReplyGrounding(CLAIM, [R('webFetch')]);
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('delegation');
  });

  test('DG-b: completed sub-delegation from the named agent backs the claim', () => {
    const delegations = [{ agentId: 'cro', result: { completed: true, response: '[from: CRO → CTO] Title confirmed.' } }];
    const { ok, violations } = checkReplyGrounding(CLAIM, [R('webFetch')], { delegations });
    expect(violations.map(v => v.family)).not.toContain('delegation');
    expect(ok).toBe(true);
  });

  test('DG-c: a completed sub-delegation from a different agent does not back the claim', () => {
    const delegations = [{ agentId: 'cco', result: { completed: true, response: 'copy done' } }];
    const { ok, violations } = checkReplyGrounding(CLAIM, [R('webFetch')], { delegations });
    expect(ok).toBe(false);
    expect(violations.map(v => v.family)).toContain('delegation');
  });

  test('DG-d: a failed sub-delegation result does not back the claim', () => {
    const delegations = [{ agentId: 'cro', result: { completed: false, ok: false, response: null } }];
    const { violations } = checkReplyGrounding(CLAIM, [R('webFetch')], { delegations });
    expect(violations.map(v => v.family)).toContain('delegation');
  });

  test('DG-e: no attribution claim — delegation family stays silent', () => {
    const reply = 'I fetched https://spokbot.org and the title is on the page.';
    const { ok, violations } = checkReplyGrounding(reply, [R('webFetch')]);
    expect(violations.map(v => v.family)).not.toContain('delegation');
    expect(ok).toBe(true);
  });
});

describe('delegation grounding — finalize wiring', () => {
  const item = { agentId: 'cto', text: '[from: CEO → CTO] Ask the Researcher to confirm the title of spokbot.org and report it.' };
  const sinceMs = Date.now() - 60000;

  beforeAll(() => {
    // The run's own webFetch receipt, so ONLY the delegation family can fire.
    const { issueReceipt } = require('../receipts');
    issueReceipt({ agentId: 'cto', tool: 'webFetch', args: { url: 'https://spokbot.org' }, result: { ok: true } });
  });
  afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

  test('DG-f: unbacked attribution + regenerator repeats it → factual fallback, claim never posts', async () => {
    finalize.init({ regenerateReply: async () => CLAIM });
    const out = await finalize.groundReplyText({ item, responseText: CLAIM, directiveSinceMs: sinceMs, subResults: [] });
    expect(out).not.toMatch(/Researcher confirmed/);
    expect(out).toMatch(/Work recorded this run: webFetch/);
  });

  test('DG-g: completed cro sub-result on record → original reply passes untouched', async () => {
    finalize.init({ regenerateReply: async () => { throw new Error('regenerator must not be called'); } });
    const subResults = [{ agentId: 'cro', result: { completed: true, response: '[from: CRO → CTO] Title confirmed.' } }];
    const out = await finalize.groundReplyText({ item, responseText: CLAIM, directiveSinceMs: sinceMs, subResults });
    expect(out).toBe(CLAIM);
  });
});
