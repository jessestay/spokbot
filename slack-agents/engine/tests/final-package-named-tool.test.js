/**
 * final package on every path + named-tool grounding (US-FW-082 / US-162, Gate 3).
 *
 * Origin: R-CEO-2 re-run 6 scored FAILS on plan §2 final-package
 * shape (2026-12-06 09:20 driver run). US-161 was live-proven
 * (in-thread milestones, self-trigger guard), but:
 *  (a) the final reply was NOT the assembled package — grounding
 *      accepted the regenerated reply, and finalize only assembles
 *      the package when grounding reduces the reply to the factual
 *      fallback line;
 *  (b) the accepted reply claimed the one-pager "has been shared
 *      with the team using the mcp_slack_slack_post_message tool"
 *      with no such receipt (fileList fail + fileWrite ok) — the
 *      claim rules judge generic verbs, not a named tool;
 *  (c) CRO's milestone was mostly planned-action narration that
 *      isUsableSubResult accepted on one substantive opener.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until:
 *  - utils/teamPackageAssembly.js exports resolveFinalReply and
 *    isUsableSubResult judges narration by sentence proportion;
 *  - utils/replyGrounding.js checkReplyGrounding reports the
 *    'named_tool' violation family.
 * The wiring the live re-run pins: directiveFinalize calls
 * resolveFinalReply for every completed run carrying sub-results.
 *
 * FPNT-a resolveFinalReply: sub-results present -> package, success path too.
 * FPNT-b resolveFinalReply: a gap leg is named, complete false.
 * FPNT-c resolveFinalReply: no sub-results -> reply unchanged.
 * FPNT-d isUsableSubResult: mostly-narration mixed text -> false.
 * FPNT-e isUsableSubResult: mostly-substantive mixed text -> true.
 * FPNT-f checkReplyGrounding: named-tool claim, no matching ok receipt -> named_tool violation.
 * FPNT-g checkReplyGrounding: named-tool claim, exact ok receipt -> no violation.
 * FPNT-h checkReplyGrounding: failed receipt does not back a named-tool claim.
 * FPNT-i checkReplyGrounding: "tool is not granted / not available" -> no violation.
 */
'use strict';

const tpa = require('../../utils/teamPackageAssembly');
const { checkReplyGrounding } = require('../../utils/replyGrounding');

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];
const CRO_OK = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Facts: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points: vendor lock-in and data leaving the network.',
  receipts: [{ tool: 'webFetch', ok: true }],
};
const CMO_OK = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};
const CCO_OK = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  text: 'Draft: Your agents, your network, your models. Spokbot is the open-source team that works where your data already lives.',
  receipts: [{ tool: 'fileWrite', ok: true }],
};
const CMO_FAILED = {
  agentId: 'cmo', role: 'messaging', status: 'failed', text: '',
  error: 'all models failed for smart (timeouts)', receipts: [],
};
// The re-run 6 CRO shape: one substantive opener, then narration.
const CRO_MIXED_NARRATION = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'No public launch reports were found in the sources checked. I will search for industry reports on self-hosted agent teams. I will now gather adoption figures from vendor blogs. Next, I will compile the pain-point quotes into a brief.',
  receipts: [],
};
// Mostly substantive work; one minor narration sentence at the end.
const CRO_MOSTLY_SUBSTANTIVE = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Facts: Spokbot is open source and self-hosted. Sysadmins cite vendor lock-in as the top pain point. CIOs cite data leaving their network as the second. Developers cite forced model choices as the third. I will now file these findings with the Exec PM.',
  receipts: [],
};

describe('finalPackage — resolveFinalReply (US-162)', () => {
  test('FPNT-a: with sub-results, the final reply IS the package even when the reply passed on its own', () => {
    expect(typeof tpa.resolveFinalReply).toBe('function');
    const out = tpa.resolveFinalReply({
      replyText: 'The one-pager work is done and the team contributed.',
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, CCO_OK],
      receipts: [
        { tool: 'webFetch', status: 'ok' },
        { tool: 'fileWrite', status: 'ok' },
      ],
    });
    expect(out.usedPackage).toBe(true);
    expect(out.complete).toBe(true);
    expect(out.text).toContain('Facts: Spokbot is open source');
    expect(out.text).toContain('Draft: Your agents, your network');
    expect(out.text).toMatch(/receipt/i);
    expect(out.text).not.toBe('The one-pager work is done and the team contributed.');
  });

  test('FPNT-b: a failed leg is an explicit gap in the resolved final package', () => {
    const out = tpa.resolveFinalReply({
      replyText: 'All done.',
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_FAILED, CCO_OK],
      receipts: [],
    });
    expect(out.usedPackage).toBe(true);
    expect(out.complete).toBe(false);
    expect(out.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(out.text).toMatch(/gap/i);
    expect(out.text).toMatch(/cmo/i);
  });

  test('FPNT-c: with no sub-results the reply passes through unchanged', () => {
    const out = tpa.resolveFinalReply({
      replyText: 'Standalone answer with no team work behind it.',
      deliverable: 'answer',
      expectedSteps: [],
      subResults: [],
      receipts: [],
    });
    expect(out.usedPackage).toBe(false);
    expect(out.text).toBe('Standalone answer with no team work behind it.');
  });
});

describe('finalPackage — mixed narration usability (US-162)', () => {
  test('FPNT-d: a mostly-narration sub-result with one substantive opener is NOT usable', () => {
    expect(tpa.isUsableSubResult(CRO_MIXED_NARRATION)).toBe(false);
  });

  test('FPNT-e: a mostly substantive sub-result with one minor narration sentence IS usable', () => {
    expect(tpa.isUsableSubResult(CRO_MOSTLY_SUBSTANTIVE)).toBe(true);
  });
});

describe('namedToolGrounding — named-tool claims (US-162)', () => {
  const CLAIM = 'The one-pager has been shared with the team using the mcp_slack_slack_post_message tool.';
  const namedToolViolations = (res) => res.violations.filter((v) => v.family === 'named_tool');

  test('FPNT-f: a named-tool claim with only other tools ok is a named_tool violation', () => {
    const res = checkReplyGrounding(CLAIM, [
      { tool: 'fileWrite', status: 'ok' },
      { tool: 'fileList', status: 'failed' },
    ]);
    expect(namedToolViolations(res).length).toBeGreaterThan(0);
    expect(res.ok).toBe(false);
  });

  test('FPNT-g: a named-tool claim backed by an exact ok receipt passes', () => {
    const res = checkReplyGrounding(CLAIM, [
      { tool: 'mcp_slack_slack_post_message', status: 'ok' },
    ]);
    expect(namedToolViolations(res)).toEqual([]);
  });

  test('FPNT-h: a failed receipt for the named tool does not back the claim', () => {
    const res = checkReplyGrounding(CLAIM, [
      { tool: 'mcp_slack_slack_post_message', status: 'failed' },
    ]);
    expect(namedToolViolations(res).length).toBeGreaterThan(0);
  });

  test('FPNT-i: stating the named tool is not granted is an honest limitation, not a violation', () => {
    const res = checkReplyGrounding(
      'The mcp_slack_slack_post_message tool is not granted for this session, so the draft was saved to a file instead.',
      [{ tool: 'fileWrite', status: 'ok' }],
    );
    expect(namedToolViolations(res)).toEqual([]);
  });

  test('FPNT-j: a camelCase named-tool claim via "via slackPost" needs a slackPost receipt', () => {
    const bad = checkReplyGrounding('The update was posted via slackPost.', [
      { tool: 'fileWrite', status: 'ok' },
    ]);
    expect(namedToolViolations(bad).length).toBeGreaterThan(0);
    const good = checkReplyGrounding('The update was posted via slackPost.', [
      { tool: 'slackPost', status: 'ok' },
    ]);
    expect(namedToolViolations(good)).toEqual([]);
  });
});
