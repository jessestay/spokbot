/**
 * package assembly bypass + review claims (US-FW-093 / US-173, Gate 3).
 *
 * Origin: R-CEO-2 re-run 16 scored FAILS on plan §2 (2026-12-09
 * 01:20 driver run). Decomposition ran, but the CMO leg timed out
 * and errored, the CRO sub-result was judged unusable, and the CCO
 * leg's only artifact was one placeholder sentence claiming the
 * draft "has been reviewed and is ready for final CRO and CMO
 * approval" — no review ever happened. Three defects combined:
 *  (a) ASSEMBLY BYPASS: resolveFinalReply built the package, but
 *      directiveFinalize posts it only when includedAgentIds is
 *      non-empty; with every leg failed/unusable the all-gaps
 *      package was discarded and the Exec PM's own prose posted
 *      instead — claiming the draft "has been written and saved",
 *      naming no receipts, disclosing no gaps.
 *  (b) REVIEW CLAIMS: replyGrounding has no 'review' family, so
 *      "has been reviewed" was never checked against any record.
 *  (c) FRAMING-ONLY ARTIFACT: the CCO artifact is a single framing /
 *      review-claim sentence; US-FW-090 counts subject terms in the
 *      judged content and the framing sentence itself carries the
 *      task's subject words, so the leg judged usable on the
 *      strength of its own claim. US-FW-091 set framing sentences
 *      aside for TEXT legs; artifact content never got the same
 *      treatment.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until:
 *  - engine/directiveFinalize.js exports chooseFinalPostText and
 *    its US-162 wiring uses it (package posts whenever one was
 *    resolved, all-gaps included);
 *  - utils/replyGrounding.js checkReplyGrounding reports the
 *    'review' violation family, backed only by a completed
 *    sub-delegation (a named reviewer must match);
 *  - utils/teamPackageAssembly.js isUsableSubResult rejects a leg
 *    whose judged artifact content is only framing / review-claim
 *    sentences.
 * Guards AB-d/AB-e, RC-e, FC-b pin the no-change shapes.
 *
 * AB-a chooseFinalPostText is exported from directiveFinalize.
 * AB-b all-gaps resolved package -> package text, not parent prose.
 * AB-c partial package -> package text.
 * AB-d no package resolved -> parent prose unchanged.
 * AB-e resolveFinalReply all-unusable: one Gap line per expected
 *      leg, parent prose absent (guard — module contract today).
 * RC-a "has been reviewed" with no delegation on record -> review.
 * RC-b "reviewed by the Researcher" + completed cro delegation ->
 *      no review violation.
 * RC-c "reviewed by the Researcher" + completed CMO delegation
 *      only -> review violation (a different agent does not back).
 * RC-d "has been reviewed" + FAILED delegation only -> review.
 * RC-e "ready for review" only -> no review violation (guard).
 * RC-f finalize-level: unbacked review claim + regenerator repeats
 *      it -> factual fallback, the claim never posts.
 * FC-a framing-only artifact content -> leg not usable.
 * FC-b genuine artifact with a framing opener -> stays usable.
 * FC-c the framing-only leg assembles as an explicit gap.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-abr-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_GAPS_PATH = path.join(TMP, '.engine-gaps.json');
delete process.env.VIKUNJA_TOKEN;
delete process.env.MACF_REPLY_GROUNDING;

jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));

const tpa = require('../../utils/teamPackageAssembly');
const { checkReplyGrounding } = require('../../utils/replyGrounding');
const finalize = require('../directiveFinalize');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';
const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];
const PARENT_PROSE = 'The draft has been written and saved and is ready for review by the CRO and CMO. Please ensure the task ID is correct and try the request again.';

// --- Re-run 16 leg shapes ---
const CRO_UNUSABLE = {
  agentId: 'cro', role: 'research', status: 'failed',
  taskText: 'Research the launch one-pager: gather Spokbot pain points for sysadmins and CIOs.',
  text: '',
  error: 'sub-result judged unusable (empty/narration) and withheld in re-run 16; failed is its assembly-equivalent',
  receipts: [],
};
const CMO_FAILED = {
  agentId: 'cmo', role: 'messaging', status: 'failed', text: '',
  error: 'all models failed for smart (timeouts)', receipts: [],
};
const CCO_FAILED = {
  agentId: 'cco', role: 'drafting', status: 'failed', text: '',
  error: 'all models failed for smart (timeouts)', receipts: [],
};
const CRO_OK = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Facts: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points: vendor lock-in and data leaving the network.',
  receipts: [{ tool: 'webFetch', ok: true }],
};
const CCO_SUBTASK = 'Write the draft of the launch one-pager for Spokbot, the open-source self-hosted agent team for sysadmins and CIOs.';
const CCO_FRAMING_ONLY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'Draft saved to launch_one_pager_draft.txt.',
  artifactContent: 'This is the draft of the launch one-pager. It has been reviewed and is ready for final CRO and CMO approval.',
  receipts: [{ tool: 'fileWrite', ok: true }],
};
const CCO_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'Draft saved to launch_one_pager_draft.txt.',
  artifactContent: 'This is the draft of the launch one-pager. Spokbot is open source and self-hosted, so sysadmins keep their data on their own network with no vendor lock-in. CIOs choose their own models instead of accepting a forced model from a cloud vendor.',
  receipts: [{ tool: 'fileWrite', ok: true }],
};

describe('assembly bypass — chooseFinalPostText (US-173)', () => {
  test('AB-a: directiveFinalize exports chooseFinalPostText', () => {
    expect(typeof finalize.chooseFinalPostText).toBe('function');
  });

  test('AB-b: an all-gaps package is the final reply, not the parent prose', () => {
    const resolved = tpa.resolveFinalReply({
      replyText: PARENT_PROSE, deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_UNUSABLE, CMO_FAILED, CCO_FAILED],
      receipts: [], taskText: TASK,
    });
    expect(resolved.usedPackage).toBe(true);
    expect(resolved.includedAgentIds).toEqual([]);
    const out = finalize.chooseFinalPostText({ postText: PARENT_PROSE, resolved });
    expect(out).toBe(resolved.text);
    expect(out).not.toMatch(/task ID is correct/);
  });

  test('AB-c: a partial package is the final reply', () => {
    const resolved = tpa.resolveFinalReply({
      replyText: PARENT_PROSE, deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_FAILED, CCO_FAILED],
      receipts: [{ tool: 'webFetch', ok: true }], taskText: TASK,
    });
    expect(resolved.usedPackage).toBe(true);
    expect(resolved.includedAgentIds.length).toBeGreaterThan(0);
    expect(finalize.chooseFinalPostText({ postText: PARENT_PROSE, resolved })).toBe(resolved.text);
  });

  test('AB-d: no package resolved -> the reply posts unchanged', () => {
    const resolved = tpa.resolveFinalReply({
      replyText: PARENT_PROSE, deliverable: 'launch one-pager',
      expectedSteps: [], subResults: [], receipts: [], taskText: TASK,
    });
    expect(resolved.usedPackage).toBe(false);
    expect(finalize.chooseFinalPostText({ postText: PARENT_PROSE, resolved })).toBe(PARENT_PROSE);
  });

  test('AB-e: resolveFinalReply all-unusable names one gap per expected leg and drops the parent prose (guard)', () => {
    const resolved = tpa.resolveFinalReply({
      replyText: PARENT_PROSE, deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_UNUSABLE, CMO_FAILED, CCO_FAILED],
      receipts: [], taskText: TASK,
    });
    expect(resolved.text).toMatch(/Gap: cro/);
    expect(resolved.text).toMatch(/Gap: cmo/);
    expect(resolved.text).toMatch(/Gap: cco/);
    expect(resolved.text).not.toMatch(/task ID is correct/);
    expect(resolved.complete).toBe(false);
  });
});

describe('review claims — reply grounding (US-173)', () => {
  const R = (tool, extra = {}) => ({ receiptId: 'rcpt_x', ts: new Date().toISOString(), agentId: 'execPM', tool, status: 'ok', artifacts: [], ...extra });
  const families = (text, delegations) => checkReplyGrounding(text, [R('fileWrite')], { delegations, selfAgentId: 'execPM' }).violations.map(v => v.family);
  const DONE = (agentId) => ({ agentId, result: { completed: true, response: '[from: X] Done.' } });

  test('RC-a: "has been reviewed" with no delegation on record is a review violation', () => {
    expect(families('The draft has been written and saved. It has been reviewed and is ready for final approval.', [])).toContain('review');
  });

  test('RC-b: "reviewed by the Researcher" is backed by a completed cro delegation', () => {
    expect(families('The draft was reviewed by the Researcher and is ready.', [DONE('cro')])).not.toContain('review');
  });

  test('RC-c: a completed delegation from a different agent does not back a named review claim', () => {
    expect(families('The draft was reviewed by the Researcher and is ready.', [DONE('cmo')])).toContain('review');
  });

  test('RC-d: a failed delegation does not back a review claim', () => {
    const failed = { agentId: 'cro', result: { completed: false, response: '' } };
    expect(families('The draft has been reviewed and is ready for final approval.', [failed])).toContain('review');
  });

  test('RC-e: "ready for review" alone is not a review claim (guard)', () => {
    expect(families('The draft is written and ready for review by the CRO and CMO.', [])).not.toContain('review');
  });

  test('RC-f: finalize-level — unbacked review claim the regenerator repeats falls back, claim never posts', async () => {
    const { issueReceipt } = require('../receipts');
    issueReceipt({ agentId: 'execPM', tool: 'fileWrite', args: { path: 'launch_one_pager_draft.txt' }, result: { ok: true } });
    const claim = 'The draft has been reviewed and is ready for final approval.';
    finalize.init({ regenerateReply: async () => claim });
    const item = { agentId: 'execPM', text: `[from: CEO → Exec PM] ${TASK}` };
    const out = await finalize.groundReplyText({ item, responseText: claim, directiveSinceMs: Date.now() - 60000, subResults: [] });
    expect(out).not.toMatch(/has been reviewed/);
    expect(out).toMatch(/Work recorded this run: fileWrite/);
  });
});

describe('framing-only artifact content (US-173)', () => {
  test('FC-a: an artifact that is only framing / review-claim sentences is not usable', () => {
    expect(tpa.isUsableSubResult(CCO_FRAMING_ONLY, { taskText: TASK })).toBe(false);
  });

  test('FC-b: a genuine artifact with a framing opener stays usable (guard)', () => {
    expect(tpa.isUsableSubResult(CCO_GENUINE, { taskText: TASK })).toBe(true);
  });

  test('FC-c: the framing-only leg assembles as an explicit gap', () => {
    const pkg = tpa.assembleTeamPackage({
      deliverable: 'launch one-pager', expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_FAILED, CCO_FRAMING_ONLY],
      receipts: [{ tool: 'webFetch', ok: true }, { tool: 'fileWrite', ok: true }],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cro');
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.gaps.map(g => g.agentId)).toContain('cco');
    expect(pkg.text).not.toMatch(/has been reviewed/);
    expect(pkg.complete).toBe(false);
  });
});

afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });
