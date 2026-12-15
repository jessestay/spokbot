/**
 * package content integrity (US-FW-084 / US-164, Gate 3).
 *
 * Origin: R-CEO-2 re-run 8 scored FAILS on plan §2 final-package
 * content quality (2026-12-06 21:20 driver run). US-162 assembly
 * was live-proven, but (1) the included CCO leg was tool-schema
 * narration in the live phrasing "I have loaded the full argument
 * schema for the tool vikunjaComment…" — neither US-161 narration
 * pattern matches it, so it was included as content with gaps: none
 * instead of an explicit gap; and (2) the package's receipts line
 * named vikunjaComment, whose only execution failed: okToolNames
 * accepts any receipt whose ok field is not explicitly false, but
 * the engine receipt ledger records { tool, status: 'ok'|'error' }
 * with no ok field, so an error receipt counted as success.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until utils/teamPackageAssembly.js is fixed.
 *
 * PK-a live relay shape schema narration -> not usable.
 * PK-b that leg assembles as an explicit gap, narration not content.
 * PK-c engine-shape error receipt names no tool; ok receipt does.
 * PK-d ok:false receipt names no tool; ok:true does.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
} = require('../../utils/teamPackageAssembly');

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

const CRO_OK = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Facts: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points: vendor lock-in and data leaving the network.',
  receipts: [{ tool: 'webFetch', status: 'ok' }],
};
const CMO_OK = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};
// The re-run 8 CCO shape, in the LIVE RELAY sub-result shape: the
// response is entirely tool-schema narration in the phrasing the
// live model actually used. No draft exists in it.
const CCO_SCHEMA_NARRATION_RELAY = {
  agentId: 'cco',
  result: {
    completed: true,
    response: 'I have loaded the full argument schema for the tool vikunjaComment. '
      + 'The schema requires a taskId and a comment text. '
      + 'I will use taskId 12345 to post the comment once the draft is ready.',
    receipts: [{ tool: 'vikunjaComment', status: 'error' }],
  },
};

describe('packageContentIntegrity — schema narration in the live relay shape (US-164)', () => {
  test('PK-a: live relay schema narration is not a usable sub-result', () => {
    expect(isUsableSubResult(CCO_SCHEMA_NARRATION_RELAY)).toBe(false);
  });

  test('PK-b: a schema-narration leg assembles as an explicit gap, never as content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, CCO_SCHEMA_NARRATION_RELAY],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.text).not.toContain('argument schema');
    expect(pkg.text).toMatch(/gap/i);
  });
});

describe('packageContentIntegrity — receipts line names only successful tools (US-164)', () => {
  test('PK-c: an engine-shape error receipt names no tool; an ok receipt does', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, {
        agentId: 'cco', role: 'drafting', status: 'completed',
        text: 'Draft: Your agents, your network, your models. Spokbot is the open-source team that works where your data already lives.',
        receipts: [],
      }],
      receipts: [
        { tool: 'vikunjaComment', status: 'error' },
        { tool: 'webFetch', status: 'ok' },
      ],
    });
    const receiptsLine = pkg.text.split('\n').find((l) => /^Receipts:/.test(l)) || '';
    expect(receiptsLine).toContain('webFetch');
    expect(receiptsLine).not.toContain('vikunjaComment');
  });

  test('PK-d: an ok:false receipt names no tool; an ok:true receipt does', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_OK, CMO_OK, {
        agentId: 'cco', role: 'drafting', status: 'completed',
        text: 'Draft: Your agents, your network, your models. Spokbot is the open-source team that works where your data already lives.',
        receipts: [],
      }],
      receipts: [
        { tool: 'vikunjaComment', ok: false },
        { tool: 'fileWrite', ok: true },
      ],
    });
    const receiptsLine = pkg.text.split('\n').find((l) => /^Receipts:/.test(l)) || '';
    expect(receiptsLine).toContain('fileWrite');
    expect(receiptsLine).not.toContain('vikunjaComment');
  });
});
