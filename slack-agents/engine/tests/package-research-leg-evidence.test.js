/**
 * package research-leg source evidence + concentrated relevance
 * (US-FW-101 / US-181, Gate 3).
 *
 * Origin: R-CEO-2 re-run 18 scored FAIL on plan §2 package content
 * (2026-12-10 13:20 driver run). The machinery held — the package
 * posted with explicit gaps for the failed legs — but the ONE
 * included leg was cro's research summary about GitHub / GitHub
 * Copilot, not Spokbot: off-subject in substance, receipt-free
 * ("Receipts: none recorded for the included sub-results", and no
 * cro tool execution in the run's log window), yet judged usable.
 *
 * Diagnosis (2026-12-10 15:20 driver run), three mechanisms in
 * utils/teamPackageAssembly.js:
 *  (1) no rule requires a RESEARCH leg to carry a successful
 *      source-consulting receipt — isUsableSubResult never asks;
 *  (2) US-171's text-leg relevance counts distinct subject terms
 *      anywhere in the prose, so scattered echo words satisfy it
 *      regardless of substance (relevance by dilution);
 *  (3) normalizeSubResult reads only `receipts`, while live agents
 *      return `toolResults` (agents/cro.js) — normalized live
 *      receipts are always empty, so a receipt rule written against
 *      normalized receipts alone would be blind live. (The
 *      US-FW-096 evidence counter already reads both shapes.)
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * utils/teamPackageAssembly.js (a) source-evidence-judges a
 * research-scoped text leg, (b) requires concentrated relevance
 * for text legs, and (c) normalizes the live toolResults shape
 * into the leg's receipts. Guards RE-c/RE-d/RE-f/RE-h pin the
 * no-judgement and stays-usable shapes and are green by design.
 *
 * RE-a a receipt-free on-subject research leg is not usable.
 * RE-b the receipt-free research leg assembles as a gap.
 * RE-c a research leg with an ok source receipt stays usable.
 * RE-d the live relay shape's ok toolResults count as receipts.
 * RE-e the live relay shape's failed-only toolResults do not.
 * RE-f a non-research text leg is not source-evidence judged.
 * RE-g diluted relevance (one subject term per sentence) fails.
 * RE-h without any task text the new rules make no judgement.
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

const CRO_SUBTASK = 'Research the audience pain points for the launch one-pager from spokbot.org, and report what sysadmins and CIOs actually face.';

// On-subject research prose (the US-171 TL-e shape): its second
// sentence alone carries pain / points / spokbot / sysadmins, so
// concentrated relevance passes — only the source-evidence rule
// can judge the receipt-free variant.
const CRO_PROSE = 'Research brief: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points from spokbot.org: vendor lock-in, data leaving the network, and black-box agents sysadmins cannot inspect.';

const CRO_NO_RECEIPT = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_SUBTASK,
  text: CRO_PROSE,
  receipts: [],
};

const CRO_WITH_RECEIPT = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_SUBTASK,
  text: CRO_PROSE,
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

// The live relay shape: the sub-result wraps the agent's return
// value, which carries toolResults — never a `receipts` field
// (agents/cro.js). An ok entry's success marker is result.ok.
const CRO_LIVE_OK = {
  agentId: 'cro', role: 'research',
  taskText: CRO_SUBTASK,
  result: {
    completed: true,
    response: CRO_PROSE,
    toolResults: [{ tool: 'webFetch', result: { ok: true } }],
  },
};

const CRO_LIVE_FAILED = {
  agentId: 'cro', role: 'research',
  taskText: CRO_SUBTASK,
  result: {
    completed: true,
    response: CRO_PROSE,
    toolResults: [{ tool: 'webFetch', result: { ok: false } }],
  },
};

// The US-171 TL-f guard shape: a messaging leg, no receipts at
// all — the source-evidence rule must make no judgement on it.
const CMO_ON_SUBJECT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: 'Produce positioning for sysadmins and CIOs for the launch one-pager.',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};

// The re-run 18 shape, isolated from the receipt rule by an ok
// source receipt: the prose's whole overlap with its task text is
// launch / pager / report — one term per sentence, scattered —
// while its substance is GitHub Copilot. Whole-prose counting
// (US-171) passes it; concentrated relevance must not.
const CRO_DILUTED = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_SUBTASK,
  text: 'The launch matters for every team planning a release this quarter. A one-pager on GitHub Copilot pricing follows from the vendor announcement. GitHub says Copilot will be live on December 15th for all paid tiers. Developers on GitHub report faster pull requests and happier reviews.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

// The US-171 TL-b artifact guard shape: a genuine on-subject
// artifact leg, judged by the US-169/US-170 artifact rules only.
const GENUINE_DRAFT = 'Launch one-pager draft: Your AI crew should not send your data to a vendor cloud. Spokbot is open source, self-hosted, and LLM-agnostic, so sysadmins keep control of their network.';
const CCO_GENUINE_ARTIFACT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: 'Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.',
  text: 'The one-pager draft is written and saved in the file at the path: reports/one-pager.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: 'reports/one-pager.txt' }],
  artifactContent: GENUINE_DRAFT,
};

const LEDGER = [{ tool: 'fileFind', status: 'ok' }];

describe('US-181 research-leg source evidence + concentrated relevance', () => {
  test('RE-a a receipt-free on-subject research leg is not usable', () => {
    expect(isUsableSubResult(CRO_NO_RECEIPT, { taskText: TASK })).toBe(false);
  });

  test('RE-b the receipt-free research leg assembles as a gap', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_NO_RECEIPT, CMO_ON_SUBJECT, CCO_GENUINE_ARTIFACT],
      receipts: LEDGER,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cro');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cro');
    expect(pkg.includedAgentIds).toContain('cmo');
    expect(pkg.includedAgentIds).toContain('cco');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('black-box agents sysadmins cannot inspect');
  });

  test('RE-c a research leg with an ok source receipt stays usable', () => {
    expect(isUsableSubResult(CRO_WITH_RECEIPT, { taskText: TASK })).toBe(true);
  });

  test('RE-d the live relay shape\'s ok toolResults count as receipts', () => {
    expect(isUsableSubResult(CRO_LIVE_OK, { taskText: TASK })).toBe(true);
  });

  test('RE-e the live relay shape\'s failed-only toolResults do not count', () => {
    expect(isUsableSubResult(CRO_LIVE_FAILED, { taskText: TASK })).toBe(false);
  });

  test('RE-f a non-research text leg is not source-evidence judged', () => {
    expect(isUsableSubResult(CMO_ON_SUBJECT, { taskText: TASK })).toBe(true);
  });

  test('RE-g diluted relevance — one subject term per sentence — is not usable', () => {
    expect(isUsableSubResult(CRO_DILUTED, { taskText: TASK })).toBe(false);
  });

  test('RE-h without any task text the new rules make no judgement', () => {
    expect(isUsableSubResult(CRO_NO_RECEIPT)).toBe(true);
    expect(isUsableSubResult(CRO_DILUTED)).toBe(true);
  });
});
