/**
 * package content quality (US-FW-089 / US-169, Gate 3).
 *
 * Origin: R-CEO-2 re-run 13 scored FAILS on plan §2 package content
 * quality (2026-12-08 05:20 driver run). Assembly, gap honesty,
 * US-167 and US-168 all held live, but:
 *  (a) the package receipts line read "Receipts: fileRead." while
 *      the run's successful executions were webFetch (cro) and
 *      fileWrite (cco) — assembleTeamPackage concatenates every
 *      sub-result's own carried receipts into the line, so a tool a
 *      leg merely carries is credited as run evidence;
 *  (b) the CCO leg wrote its own delegation instruction text into
 *      reports/status.txt and reported that file as the finished
 *      one-pager draft — an echo-write presented as the deliverable;
 *  (c) the CRO leg fetched https://www.example.com and produced a
 *      brief about the Example Domain page for a launch one-pager
 *      task — a real execution aimed at an irrelevant placeholder.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). This suite is
 * RED until utils/teamPackageAssembly.js is fixed.
 *
 * PC-a ledger-only receipts: leg-carried fileRead never credited.
 * PC-b empty ledger + leg receipts -> "none recorded" line.
 * PC-c echo-write leg (artifact content == its task text) unusable.
 * PC-d echo-write leg assembles as an explicit gap, text not content.
 * PC-e genuine artifact content (differs from task) stays usable.
 * PC-f example.com-only research for an unrelated task unusable.
 * PC-g example.com research assembles as an explicit gap.
 * PC-h example.com asked about by the task itself stays usable.
 * PC-i on-target research (spokbot.org) stays usable + included.
 * PC-j echo + off-target + missing legs: all gaps, not complete.
 * PC-k no task text supplied -> new rules make no judgement.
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

// The re-run 13 CRO shape: a real, successful fetch of a placeholder
// target, producing a brief about that placeholder page.
const CRO_EXAMPLE_COM = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Research brief: the Example Domain page is a documentation reference page. It describes example.com as reserved for documentation examples. Please supply the audience pain points for the launch.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://www.example.com' }],
};

// An on-target research leg for the same task.
const CRO_ON_TARGET = {
  agentId: 'cro', role: 'research', status: 'completed',
  text: 'Research brief: Spokbot is open source, self-hosted, and LLM-agnostic. Pain points from spokbot.org: vendor lock-in, data leaving the network, and black-box agents sysadmins cannot inspect.',
  receipts: [{ tool: 'webFetch', status: 'ok', argsSummary: 'https://spokbot.org' }],
};

const CMO_OK = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};

// The re-run 13 CCO shape: the fileWrite is real, but the file's
// read-back content is the leg's own sub-task instruction verbatim.
const CCO_SUBTASK = 'Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.';
const CCO_ECHO_WRITE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The draft content for the one-pager has been written and saved in the file at the path: reports/status.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: 'reports/status.txt' }],
  artifactContent: CCO_SUBTASK,
};

// A genuine file deliverable: content is a real draft, not the order.
const CCO_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_SUBTASK,
  text: 'The one-pager draft is written and saved in the file at the path: reports/one-pager.txt. It leads with the vendor lock-in pain point and the self-hosted answer.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: 'reports/one-pager.txt' }],
  artifactContent: 'Launch one-pager draft: Your AI crew should not send your data to a vendor cloud. Spokbot is open source, self-hosted, and LLM-agnostic, so sysadmins keep control.',
};

const LEDGER_RERUN13 = [
  { tool: 'webFetch', status: 'ok' },
  { tool: 'fileWrite', status: 'ok' },
];

describe('US-169 package content quality', () => {
  test('PC-a receipts line names only the run ledger tools, never a leg-carried tool', () => {
    const legClaimingFileRead = {
      ...CMO_OK,
      receipts: [{ tool: 'fileRead', status: 'ok' }],
    };
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, legClaimingFileRead, CCO_GENUINE],
      receipts: LEDGER_RERUN13,
      taskText: TASK,
    });
    const line = pkg.text.split('\n').find((l) => l.startsWith('Receipts:'));
    expect(line).toBe('Receipts: webFetch, fileWrite.');
    expect(pkg.text).not.toMatch(/Receipts:[^\n]*fileRead/);
  });

  test('PC-b an empty ledger yields the none-recorded line even when legs carry receipts', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, CMO_OK, CCO_GENUINE],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.text).toContain('Receipts: none recorded for the included sub-results.');
  });

  test('PC-c an echo-write leg is not usable when judged with its task text', () => {
    expect(isUsableSubResult(CCO_ECHO_WRITE, { taskText: TASK })).toBe(false);
  });

  test('PC-d an echo-write leg assembles as an explicit gap and its text is not content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, CMO_OK, CCO_ECHO_WRITE],
      receipts: LEDGER_RERUN13,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('reports/status.txt');
  });

  test('PC-e a genuine artifact whose content differs from the task stays usable', () => {
    expect(isUsableSubResult(CCO_GENUINE, { taskText: TASK })).toBe(true);
  });

  test('PC-f an example.com-only research leg for an unrelated task is not usable', () => {
    expect(isUsableSubResult(CRO_EXAMPLE_COM, { taskText: TASK })).toBe(false);
  });

  test('PC-g an off-target research leg assembles as an explicit gap', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_EXAMPLE_COM, CMO_OK, CCO_GENUINE],
      receipts: LEDGER_RERUN13,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cro');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cro');
    expect(pkg.text).not.toContain('Example Domain page is a documentation reference');
  });

  test('PC-h example.com research stays usable when the task itself asks about example.com', () => {
    expect(isUsableSubResult(CRO_EXAMPLE_COM, {
      taskText: 'Summarize what the example.com documentation page says.',
    })).toBe(true);
  });

  test('PC-i an on-target research leg stays usable and is included', () => {
    expect(isUsableSubResult(CRO_ON_TARGET, { taskText: TASK })).toBe(true);
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_ON_TARGET, CMO_OK, CCO_GENUINE],
      receipts: LEDGER_RERUN13,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cro');
    expect(pkg.text).toContain('vendor lock-in, data leaving the network');
  });

  test('PC-j echo, off-target, and missing legs are all gaps and the package is not complete', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CRO_EXAMPLE_COM, CCO_ECHO_WRITE],
      receipts: LEDGER_RERUN13,
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toEqual([]);
    expect(pkg.gaps.map((g) => g.agentId).sort()).toEqual(['cco', 'cmo', 'cro']);
    expect(pkg.complete).toBe(false);
  });

  test('PC-k without a task text the echo and relevance rules make no judgement', () => {
    expect(isUsableSubResult(CCO_ECHO_WRITE)).toBe(true);
    expect(isUsableSubResult(CRO_EXAMPLE_COM)).toBe(true);
  });
});
