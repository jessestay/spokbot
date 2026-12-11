/**
 * package text-leg relevance + framing claims (US-FW-091 / US-171, Gate 3).
 *
 * Origin: R-CEO-2 re-run 15 scored FAILS on plan §2 package content
 * quality (2026-12-08 19:20 driver run). US-170 held in its designed
 * shape, but no leg produced a fileWrite artifact at all, so its
 * artifact-scoped draft-relevance rule correctly made no judgement —
 * and the package still shipped three defective TEXT-ONLY legs as
 * full included legs, gaps: none:
 *  (a) a CMO diary fragment presented as "the initial draft of the
 *      launch one-pager";
 *  (b) a CRO leg that reported a failed fetch and invented generic
 *      pain points (timelines, roles, KPIs) plus an irrelevant fact;
 *  (c) a CCO leg of empty meta-commentary claiming the draft text
 *      "has been provided" while providing none.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until utils/teamPackageAssembly.js relevance-judges a text-only
 * leg's prose (framing sentences set aside) against the leg's OWN
 * task text. Guards TL-e…TL-i pin the no-judgement shapes: on-subject
 * prose, artifact legs (US-169/US-170 govern), legs with no task
 * text of their own (the US-169 on-target shapes), and no task text
 * supplied at all.
 *
 * TL-a framed off-subject diary prose is not usable.
 * TL-b the diary leg assembles as a gap; on-subject legs included.
 * TL-c a framing-only "has been provided" leg is not usable.
 * TL-d an invented generic research leg is not usable.
 * TL-e an on-subject research text leg stays usable.
 * TL-f an on-subject messaging text leg stays usable.
 * TL-g an artifact leg is not text-judged (genuine artifact usable).
 * TL-h a text leg with no task text of its own is not text-judged.
 * TL-i without any task text the rule makes no judgement.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

// --- The three re-run 15 shapes (each leg carries its own task text,
// as live delegation sub-results do) ---

const CMO_SUBTASK = 'Produce the initial draft of the launch one-pager for Spokbot, aimed at sysadmins and CIOs.';
const CMO_DIARY_FRAMED = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_SUBTASK,
  text: 'Here is the initial draft of the launch one-pager. I woke up Thursday to a draft blog post I did not write. It is not perfect. But it is mine, and it taught me to keep a braver morning routine.',
  receipts: [],
};

const CCO_SUBTASK = 'Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.';
const CCO_FRAMING_ONLY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The draft text for the launch one-pager has been provided. The next step is a review pass before the team lead signs off.',
  receipts: [],
};

const CRO_SUBTASK = 'Research the audience pain points for the launch one-pager from spokbot.org, and report what sysadmins and CIOs actually face.';
const CRO_GENERIC_INVENTION = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_SUBTASK,
  text: 'Research brief: the source fetch failed, so I estimated instead. Teams usually struggle with slipped timelines, unclear roles, and missed KPIs. The favorite status color of the user is teal.',
  receipts: [],
};

// --- Guards ---

// On-subject research prose: shares research / pain / points /
// sysadmins with its own task text.
const CRO_ON_SUBJECT = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_SUBTASK,
  text: 'Research brief: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points from spokbot.org: vendor lock-in, data leaving the network, and black-box agents sysadmins cannot inspect.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

// On-subject messaging prose: shares sysadmins / CIOs with its task.
const CMO_ON_SUBJECT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: 'Produce positioning for sysadmins and CIOs for the launch one-pager.',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};

// An artifact leg: judged by the US-169/US-170 artifact rules only.
// Its prose is a short framing line; its artifact is a genuine draft.
const GENUINE_DRAFT = 'Launch one-pager draft: Your AI crew should not send your data to a vendor cloud. Spokbot is open source, self-hosted, and LLM-agnostic, so sysadmins keep control of their network.';
const CCO_GENUINE_ARTIFACT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The one-pager draft is written and saved in the file at the path: reports/one-pager.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: 'reports/one-pager.txt' }],
  artifactContent: GENUINE_DRAFT,
};

// The US-169 on-target shape: a text leg with NO task text of its
// own. The package task text alone must not trigger text judgement.
const CRO_NO_OWN_TASK = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Research brief: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points from spokbot.org: vendor lock-in, data leaving the network, and black-box agents sysadmins cannot inspect.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

const LEDGER = [{ tool: 'fileFind', status: 'ok' }];

describe('US-171 text-leg relevance + framing claims', () => {
  test('TL-a framed off-subject diary prose is not usable', () => {
    expect(isUsableSubResult(CMO_DIARY_FRAMED, { taskText: TASK })).toBe(false);
  });

  test('TL-b the diary leg assembles as a gap and the on-subject legs are included', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_SUBJECT, CMO_DIARY_FRAMED, CCO_GENUINE_ARTIFACT],
      receipts: LEDGER,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(pkg.includedAgentIds).toContain('cro');
    expect(pkg.includedAgentIds).toContain('cco');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('braver morning routine');
  });

  test('TL-c a framing-only "has been provided" leg is not usable', () => {
    expect(isUsableSubResult(CCO_FRAMING_ONLY, { taskText: TASK })).toBe(false);
  });

  test('TL-d an invented generic research leg is not usable', () => {
    expect(isUsableSubResult(CRO_GENERIC_INVENTION, { taskText: TASK })).toBe(false);
  });

  test('TL-e an on-subject research text leg stays usable', () => {
    expect(isUsableSubResult(CRO_ON_SUBJECT, { taskText: TASK })).toBe(true);
  });

  test('TL-f an on-subject messaging text leg stays usable', () => {
    expect(isUsableSubResult(CMO_ON_SUBJECT, { taskText: TASK })).toBe(true);
  });

  test('TL-g an artifact leg is not text-judged — its genuine artifact stays usable', () => {
    expect(isUsableSubResult(CCO_GENUINE_ARTIFACT, { taskText: TASK })).toBe(true);
  });

  test('TL-h a text leg with no task text of its own is not text-judged', () => {
    expect(isUsableSubResult(CRO_NO_OWN_TASK, { taskText: TASK })).toBe(true);
    expect(isUsableSubResult(CMO_DIARY_FRAMED, { taskText: TASK })).toBe(false);
    const diaryNoOwnTask = { ...CMO_DIARY_FRAMED };
    delete diaryNoOwnTask.taskText;
    expect(isUsableSubResult(diaryNoOwnTask, { taskText: TASK })).toBe(true);
  });

  test('TL-i without any task text the rule makes no judgement', () => {
    expect(isUsableSubResult(CMO_DIARY_FRAMED)).toBe(true);
    expect(isUsableSubResult(CCO_FRAMING_ONLY)).toBe(true);
    expect(isUsableSubResult(CRO_GENERIC_INVENTION)).toBe(true);
  });
});
