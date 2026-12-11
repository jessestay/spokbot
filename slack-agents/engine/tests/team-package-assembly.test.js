/**
 * team package assembly (US-FW-081 / US-161, Gate 3).
 *
 * Origin: R-CEO-2 re-run 5 scored FAILS on plan §2 team-work shape
 * (2026-12-06 03:20 driver run). Decomposition (US-FW-079) fired
 * live, but the CMO leg timed out with no sub-result and no gap
 * was reported; CRO/CCO replies landed TOP-LEVEL instead of
 * in-thread (CCO's was schema narration, not a draft); no
 * milestones appeared in-thread; the final reply was only the
 * grounding fallback line. CRO's top-level reply was then claimed
 * as a new directive (self-trigger loop).
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
 * under test, utils/teamPackageAssembly.js, does NOT exist yet —
 * this suite is RED until it lands, together with its wiring:
 * the delegation execution path posts sub-results through the
 * threaded-post builder, finalize assembles the final reply with
 * assembleTeamPackage, and intake consults shouldClaimAsDirective.
 *
 * TPA-a buildSubResultPost threads to the originating directive.
 * TPA-b isUsableSubResult rejects empty / narration / schema text.
 * TPA-c assemble: all usable legs -> sections + receipts, complete.
 * TPA-d assemble: a failed/missing leg -> explicit gap, incomplete.
 * TPA-e assemble: an unusable leg -> gap, narration not content.
 * TPA-f shouldClaimAsDirective: crew sub-result -> false; human -> true.
 */
'use strict';

const {
  buildSubResultPost,
  isUsableSubResult,
  assembleTeamPackage,
  shouldClaimAsDirective,
} = require('../../utils/teamPackageAssembly');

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
// The re-run 5 CCO shape: schema narration posted as the reply.
const CCO_NARRATION = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  text: 'I have loaded the schema for the vikunjaComment tool and I will now proceed to draft the one-pager.',
  receipts: [],
};
// The re-run 5 CMO shape: the leg failed on model timeouts.
const CMO_FAILED = {
  agentId: 'cmo', role: 'messaging', status: 'failed',
  text: '', error: 'all models failed for smart (timeouts)',
  receipts: [],
};

describe('teamPackageAssembly — threaded sub-result posts (US-161)', () => {
  test('TPA-a: a usable sub-result post is threaded to the originating directive', () => {
    const post = buildSubResultPost({
      originChannel: 'C-TEAM', originTs: '1796545751.765469', subResult: CRO_OK,
    });
    expect(post).not.toBeNull();
    expect(post.channel).toBe('C-TEAM');
    expect(post.threadTs).toBe('1796545751.765469');
    expect(post.text).toContain('Facts: Spokbot is open source');
  });

  test('TPA-a2: an unusable sub-result builds no milestone post', () => {
    expect(buildSubResultPost({
      originChannel: 'C-TEAM', originTs: '1796545751.765469', subResult: CCO_NARRATION,
    })).toBeNull();
  });
});

describe('teamPackageAssembly — sub-result quality (US-161)', () => {
  test('TPA-b: narration, schema text, empty and failed results are not usable', () => {
    expect(isUsableSubResult(CCO_NARRATION)).toBe(false);
    expect(isUsableSubResult({ agentId: 'cro', status: 'completed', text: 'I will now gather the facts.' })).toBe(false);
    expect(isUsableSubResult({ agentId: 'cro', status: 'completed', text: '   ' })).toBe(false);
    expect(isUsableSubResult(CMO_FAILED)).toBe(false);
    expect(isUsableSubResult(null)).toBe(false);
  });

  test('TPA-b2: a completed sub-result with substantive text is usable', () => {
    expect(isUsableSubResult(CRO_OK)).toBe(true);
    expect(isUsableSubResult(CCO_OK)).toBe(true);
  });
});

describe('teamPackageAssembly — final package assembly (US-161)', () => {
  test('TPA-c: all usable legs assemble a complete package naming agents and receipts', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, CCO_OK],
      receipts: [
        { tool: 'webFetch', ok: true, agentId: 'cro' },
        { tool: 'fileWrite', ok: true, agentId: 'cco' },
      ],
    });
    expect(pkg.complete).toBe(true);
    expect(pkg.gaps).toEqual([]);
    expect(pkg.includedAgentIds).toEqual(expect.arrayContaining(['cro', 'cmo', 'cco']));
    expect(pkg.text).toContain('Facts: Spokbot is open source');
    expect(pkg.text).toContain('Draft: Your agents, your network');
    expect(pkg.text).toMatch(/receipt/i);
    expect(pkg.text).toContain('webFetch');
    expect(pkg.text).toContain('fileWrite');
  });

  test('TPA-d: a failed specialist leg is an explicit gap, never silently omitted', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_FAILED, CCO_OK],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(pkg.text).toMatch(/gap/i);
    expect(pkg.text).toMatch(/cmo/i);
    expect(pkg.includedAgentIds).not.toContain('cmo');
  });

  test('TPA-d2: a missing specialist leg is also an explicit gap', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CCO_OK],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
  });

  test('TPA-e: an unusable leg counts as a gap and its narration is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, CCO_NARRATION],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.text).not.toContain('loaded the schema');
  });
});

describe('teamPackageAssembly — self-trigger guard (US-161)', () => {
  test('TPA-f: a crew-authored sub-result reply is never claimed as a new directive', () => {
    // The re-run 5 CRO shape: a top-level reply authored by a crew agent.
    expect(shouldClaimAsDirective(
      { ts: '1796547055.474429', authorAgentId: 'cro', text: 'Timeline restatement from the Researcher.' },
      {},
    )).toBe(false);
    // A ts recorded as a sub-result post is not claimed either, whoever
    // the poller thinks authored it.
    expect(shouldClaimAsDirective(
      { ts: '1796547055.607379', text: 'Draft milestone from the CCO.' },
      { knownSubResultTs: ['1796547055.607379'] },
    )).toBe(false);
  });

  test('TPA-f2: a human-authored directive is claimed', () => {
    expect(shouldClaimAsDirective(
      { ts: '1796600000.000100', authorAgentId: null, text: 'Take the launch one-pager from idea to reviewed draft by Friday.' },
      { knownSubResultTs: ['1796547055.607379'] },
    )).toBe(true);
  });
});
