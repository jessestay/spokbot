/**
 * package content-free drafting + sub-result receipt propagation
 * (US-FW-104 / US-184, Gate 3).
 *
 * Origin: R-CEO-2 re-run 21 scored FAIL on plan §2 (2026-12-11
 * 11:20 driver run). US-183's invented-file failure did NOT recur
 * and both included legs' claimed files verified on disk, but:
 *  (a) the included CCO drafting artifact (131 bytes) merely
 *      restated the original request verbatim — it contains no
 *      one-pager draft at all. isEchoWrite compares judged content
 *      only against the leg's OWN task text with exact normalized
 *      equality, and a US-FW-102 leg task is a longer instruction
 *      (artifact path + naming instruction + quoted request), so a
 *      restatement of the request, or of one leg-task sentence,
 *      is never equal to the whole leg task and passes;
 *  (b) the package read "Receipts: none recorded for the included
 *      sub-results" even though the poller log shows fileWrite
 *      -> ok for cro, cmo and cco alike. assembleTeamPackage
 *      builds the receipts line ONLY from the caller-supplied run
 *      ledger (the US-FW-089 rule, from when leg-carried receipts
 *      were the only sub-result shape); since US-FW-101 live legs
 *      return engine-recorded toolResults, but normalization
 *      discards their provenance, so assembly cannot credit the
 *      engine's own records without also crediting leg
 *      self-reports (which US-169 correctly forbids).
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly (a) judges judged artifact content as an
 * echo when it is normalized-equal to, or normalized-contained
 * in, EITHER the leg's own task text OR the assembly task text,
 * and (b) builds the package receipts line from the caller
 * ledger PLUS the engine-recorded toolResults of the INCLUDED
 * legs only (ledger first, de-duplicated, successes only),
 * while a leg's self-reported `receipts` field stays uncredited.
 * Guards CF-d, CF-e, RP-b, RP-c, RP-d and RP-f pin the
 * stays-usable / never-credited shapes and are green by design.
 *
 * CF-a artifact == assembly task, own leg task longer -> unusable.
 * CF-b the content-free leg assembles as a gap, content absent.
 * CF-c artifact == a verbatim sentence of its own leg task -> unusable.
 * CF-d a genuine draft differing from both tasks stays usable.
 * CF-e no task text supplied -> no content-free judgement.
 * CF-f a non-drafting leg restating the assembly task is also unusable.
 * RP-a live toolResults fileWrite ok, empty ledger -> line names it.
 * RP-b self-reported receipts field only -> "none recorded" line.
 * RP-c failed live toolResults -> "none recorded" line.
 * RP-d a gap leg's live toolResults are not credited.
 * RP-e ledger webFetch + live fileWrite -> "webFetch, fileWrite".
 * RP-f ledger fileWrite + live fileWrite -> named once.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';

// The US-FW-102 leg-task shape: a longer instruction carrying the
// artifact path, the naming instruction, and the original request.
const CCO_LEG_TASK = 'Write the launch one-pager draft for Spokbot. Write your output to the file slice2/team/one-pager-drafting.txt and name that file in your reply. Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

// The re-run 21 shape: the drafting artifact's content is the
// original request verbatim — no draft body at all — while the
// leg's prose reply is substantive and on-subject, so only the
// content-free rule can judge it.
const CCO_CONTENT_FREE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_LEG_TASK,
  text: 'The one-pager draft is written and saved in the file at the path: slice2/team/one-pager-drafting.txt. It leads with the vendor lock-in pain point for sysadmins.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: 'slice2/team/one-pager-drafting.txt' } }],
  artifactContent: TASK,
};

// Judged content that is one verbatim sentence of the leg's own
// task text — contained in it, not equal to the whole.
const CCO_CONTAINED_ECHO = {
  ...CCO_CONTENT_FREE,
  artifactContent: 'Produce the actual draft text, not a plan to draft it.',
};

const CCO_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_LEG_TASK,
  text: 'The one-pager draft is written and saved in the file at the path: slice2/team/one-pager-drafting.txt. It leads with the vendor lock-in pain point for sysadmins.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: 'slice2/team/one-pager-drafting.txt' } }],
  artifactContent: 'Launch one-pager draft: Your AI crew should not send your data to a vendor cloud. Spokbot is open source, self-hosted, and LLM-agnostic, so sysadmins keep control of their own network and choose their own model.',
};

const CMO_CONTENT_FREE = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: 'Produce positioning for sysadmins and CIOs for the launch one-pager. Ground it in the research brief and name the audience pain points.',
  text: 'Messaging for the launch one-pager is written and saved in the file at the path: slice2/team/one-pager-messaging.txt.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: 'slice2/team/one-pager-messaging.txt' } }],
  artifactContent: TASK,
};

// The live relay shape (US-FW-101): the agent's real executions
// arrive as toolResults on the inner result, not as a receipts
// field. On-subject drafting prose, so the leg is included.
const CCO_LIVE_WRITE = {
  agentId: 'cco', role: 'drafting',
  result: {
    completed: true,
    response: 'For the launch one-pager, Spokbot keeps sysadmin data on their own network, with no vendor lock-in and no forced model, and the draft speaks to CIOs reviewing it by Friday.',
    toolResults: [
      { tool: 'fileWrite', result: { ok: true, argsSummary: { path: 'slice2/team/one-pager-drafting.txt' } } },
    ],
  },
};

const CCO_SELF_REPORTED = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  text: 'For the launch one-pager, Spokbot keeps sysadmin data on their own network, with no vendor lock-in and no forced model, and the draft speaks to CIOs reviewing it by Friday.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: 'slice2/team/one-pager-drafting.txt' } }],
};

const CCO_LIVE_FAILED = {
  agentId: 'cco', role: 'drafting',
  result: {
    completed: true,
    response: 'For the launch one-pager, Spokbot keeps sysadmin data on their own network, with no vendor lock-in and no forced model, and the draft speaks to CIOs reviewing it by Friday.',
    toolResults: [
      { tool: 'fileWrite', result: { ok: false } },
    ],
  },
};

function receiptsLine(pkg) {
  return pkg.text.split('\n').find((l) => l.startsWith('Receipts:')) || '';
}

describe('US-184 content-free drafting + receipt propagation', () => {
  test('CF-a artifact content equal to the assembly task is not usable even when the leg task differs', () => {
    expect(isUsableSubResult(CCO_CONTENT_FREE, { taskText: TASK })).toBe(false);
  });

  test('CF-b a content-free leg assembles as a gap and its restated content is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_CONTENT_FREE],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.complete).toBe(false);
  });

  test('CF-c artifact content contained verbatim in its own leg task is not usable', () => {
    expect(isUsableSubResult(CCO_CONTAINED_ECHO, { taskText: TASK })).toBe(false);
  });

  test('CF-d a genuine draft differing from both task texts stays usable', () => {
    expect(isUsableSubResult(CCO_GENUINE, { taskText: TASK })).toBe(true);
  });

  test('CF-e without a task text the content-free rule makes no judgement', () => {
    expect(isUsableSubResult(CCO_CONTENT_FREE)).toBe(true);
  });

  test('CF-f a non-drafting leg whose artifact restates the assembly task is not usable', () => {
    expect(isUsableSubResult(CMO_CONTENT_FREE, { taskText: TASK })).toBe(false);
  });

  test('RP-a an included leg\'s successful live toolResults reach the receipts line on an empty ledger', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_LIVE_WRITE],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cco');
    expect(receiptsLine(pkg)).toBe('Receipts: fileWrite.');
  });

  test('RP-b a leg\'s self-reported receipts field is never credited', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_SELF_REPORTED],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cco');
    expect(receiptsLine(pkg)).toBe('Receipts: none recorded for the included sub-results.');
  });

  test('RP-c failed live toolResults are not credited', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_LIVE_FAILED],
      receipts: [],
      taskText: TASK,
    });
    expect(receiptsLine(pkg)).toBe('Receipts: none recorded for the included sub-results.');
  });

  test('RP-d a gap leg\'s live toolResults are not credited', () => {
    const gapLeg = {
      agentId: 'cmo', role: 'messaging',
      result: {
        completed: false,
        response: '',
        toolResults: [{ tool: 'webFetch', result: { ok: true } }],
      },
    };
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_SELF_REPORTED, gapLeg],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(receiptsLine(pkg)).toBe('Receipts: none recorded for the included sub-results.');
  });

  test('RP-e ledger tools and included-leg live tools merge, ledger first', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_LIVE_WRITE],
      receipts: [{ tool: 'webFetch', status: 'ok' }],
      taskText: TASK,
    });
    expect(receiptsLine(pkg)).toBe('Receipts: webFetch, fileWrite.');
  });

  test('RP-f a tool in both the ledger and a live leg is named once', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_LIVE_WRITE],
      receipts: [{ tool: 'fileWrite', status: 'ok' }],
      taskText: TASK,
    });
    expect(receiptsLine(pkg)).toBe('Receipts: fileWrite.');
  });
});
