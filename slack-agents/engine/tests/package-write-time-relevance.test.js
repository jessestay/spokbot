/**
 * package write-time capture + draft relevance (US-FW-090 / US-170, Gate 3).
 *
 * Origin: R-CEO-2 re-run 14 scored FAILS on plan §2 package content
 * quality (2026-12-08 11:20 driver run). US-169's receipts rule was
 * live-proven, but:
 *  (a) its echo rule compares a leg's task text against the file's
 *      content READ BACK AT ASSEMBLY TIME. In re-run 14 the CMO leg
 *      wrote its own instruction text into reports/status.txt and
 *      the CCO leg then overwrote the same path with its final text,
 *      so neither leg's read-back was its own write, no echo was
 *      rejected, and the CMO leg was included on a claim about a
 *      file that no longer held anything it wrote;
 *  (b) the CCO leg's surviving artifact was a first-person couch /
 *      blog narrative sharing no subject with the one-pager task —
 *      not an echo, not placeholder research, so no rule rejected it.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until utils/teamPackageAssembly.js judges each leg on the
 * content that leg itself wrote (from its own fileWrite receipts)
 * and applies the draft-relevance rule.
 *
 * WR-a shared-path overwrite does not launder an echo-write.
 * WR-b echo leg assembles as a gap; the genuine writer is included.
 * WR-c a leg is judged on its LAST own write (echo superseded by a
 *      genuine overwrite from the same leg stays usable).
 * WR-d receipts carrying no content fall back to the US-169
 *      assembly-time read-back (echo still rejected).
 * WR-e an off-subject draft artifact is not usable.
 * WR-f an off-subject draft assembles as an explicit gap.
 * WR-g an on-subject draft artifact stays usable.
 * WR-h a leg with no artifact content is not draft-relevance judged.
 * WR-i without a task text the new rules make no judgement.
 * WR-j normalizeSubResult exposes the leg's last own write as
 *      writtenContent, and a redacted { bytes } content summary
 *      carries no content.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
  normalizeSubResult,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

const CRO_ON_TARGET = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Research brief: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points from spokbot.org: vendor lock-in, data leaving the network, and black-box agents sysadmins cannot inspect.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

const CMO_SUBTASK = 'Take the launch one-pager from idea to reviewed draft by Friday. Produce positioning for sysadmins and CIOs.';
const GENUINE_DRAFT = 'Launch one-pager draft: Your AI crew should not send your data to a vendor cloud. Spokbot is open source, self-hosted, and LLM-agnostic, so sysadmins keep control of their network.';

// Re-run 14 CMO shape: its own write to the shared path was an echo
// of its instruction; the assembly-time read-back (supplied here as
// artifactContent) is the OTHER leg's final text, which under US-169
// laundered the echo into a pass.
const CMO_ECHO_SHARED_PATH = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_SUBTASK,
  text: 'I have prepared the one-pager in your requested style and voice. It is now saved as reports/status.txt.',
  receipts: [{
    tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt',
    artifacts: [{ kind: 'file', ref: 'reports/status.txt', excerpt: CMO_SUBTASK }],
  }],
  artifactContent: GENUINE_DRAFT,
};

// The genuine writer of the shared path: its own last write IS the
// final content, and it is on-subject for its task.
const CCO_SUBTASK = 'Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.';
const CCO_GENUINE_SHARED_PATH = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The one-pager draft is written and saved in the file at the path: reports/status.txt. It leads with the vendor lock-in pain point and the self-hosted answer.',
  receipts: [{
    tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt',
    artifacts: [{ kind: 'file', ref: 'reports/status.txt', excerpt: GENUINE_DRAFT }],
  }],
  artifactContent: GENUINE_DRAFT,
};

// A leg that echoed first and then fixed its own file: judged on
// its last own write.
const CCO_ECHO_THEN_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The one-pager draft is written and saved in the file at the path: reports/status.txt. It leads with the vendor lock-in pain point and the self-hosted answer.',
  receipts: [
    { tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt', artifacts: [{ kind: 'file', ref: 'reports/status.txt', excerpt: CCO_SUBTASK }] },
    { tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt', artifacts: [{ kind: 'file', ref: 'reports/status.txt', excerpt: GENUINE_DRAFT }] },
  ],
  artifactContent: GENUINE_DRAFT,
};

// Receipts in the ledger's redacted shape carry no content: the
// US-169 read-back fallback must still judge this leg.
const CCO_ECHO_REDACTED_RECEIPT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The draft content for the one-pager has been written and saved in the file at the path: reports/status.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { content: { bytes: 112 } } }],
  artifactContent: CCO_SUBTASK,
};

// Re-run 14 CCO artifact shape: a fluent first-person couch/blog
// narrative. Its only subject-term overlap with the task is the
// generic word "draft".
const COUCH_ARTIFACT = 'I woke up Thursday to a draft blog post I would not write sober. I am delusional about how good it is, honestly. It sits there on the couch of my drafts folder, smug and unfinished, waiting for a braver morning.';
const CCO_OFF_SUBJECT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The draft is written and saved in the file at the path: reports/status.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt' }],
  artifactContent: COUCH_ARTIFACT,
};

const LEDGER = [
  { tool: 'webFetch', status: 'ok' },
  { tool: 'fileWrite', status: 'ok' },
];

describe('US-170 write-time artifact capture + draft relevance', () => {
  test('WR-a a shared-path overwrite does not launder an echo-write', () => {
    expect(isUsableSubResult(CMO_ECHO_SHARED_PATH, { taskText: TASK })).toBe(false);
  });

  test('WR-b the echo leg assembles as a gap and the genuine writer is included', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, CMO_ECHO_SHARED_PATH, CCO_GENUINE_SHARED_PATH],
      receipts: LEDGER,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(pkg.includedAgentIds).toContain('cco');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('I have prepared the one-pager in your requested style');
  });

  test('WR-c a leg is judged on its last own write, not a superseded echo', () => {
    expect(isUsableSubResult(CCO_ECHO_THEN_GENUINE, { taskText: TASK })).toBe(true);
  });

  test('WR-d receipts carrying no content fall back to the assembly-time read-back', () => {
    expect(isUsableSubResult(CCO_ECHO_REDACTED_RECEIPT, { taskText: TASK })).toBe(false);
  });

  test('WR-e an off-subject draft artifact is not usable', () => {
    expect(isUsableSubResult(CCO_OFF_SUBJECT, { taskText: TASK })).toBe(false);
  });

  test('WR-f an off-subject draft assembles as an explicit gap', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, CCO_OFF_SUBJECT],
      receipts: LEDGER,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.text).not.toContain('couch of my drafts folder');
  });

  test('WR-g an on-subject draft artifact stays usable', () => {
    expect(isUsableSubResult(CCO_GENUINE_SHARED_PATH, { taskText: TASK })).toBe(true);
  });

  test('WR-h a leg with no artifact content is not draft-relevance judged', () => {
    const messagingOnly = {
      agentId: 'cmo', role: 'messaging', status: 'completed',
      taskText: CMO_SUBTASK,
      text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
      receipts: [],
    };
    expect(isUsableSubResult(messagingOnly, { taskText: TASK })).toBe(true);
  });

  test('WR-i without a task text the new rules make no judgement', () => {
    expect(isUsableSubResult(CMO_ECHO_SHARED_PATH)).toBe(true);
    expect(isUsableSubResult(CCO_OFF_SUBJECT)).toBe(true);
  });

  test('WR-j normalizeSubResult exposes the last own write and ignores redacted summaries', () => {
    expect(normalizeSubResult(CCO_ECHO_THEN_GENUINE).writtenContent).toBe(GENUINE_DRAFT);
    expect(normalizeSubResult(CCO_ECHO_REDACTED_RECEIPT).writtenContent).toBeNull();
  });
});
