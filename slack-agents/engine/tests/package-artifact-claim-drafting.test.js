/**
 * package artifact-claim verification + drafting-leg relevance
 * (US-FW-103 / US-183, Gate 3).
 *
 * Origin: R-CEO-2 re-run 20 scored FAIL on plan §2 (2026-12-11
 * 03:20 driver run). The ONE leg the package included, the CCO
 * drafting leg, claimed "File written to disk at path
 * 'slice2/team/one-pager-drafting.txt'" — no such file exists and
 * the poller log shows no CCO fileWrite at all — and its draft
 * invented a different product ("Customer Service AI") with no
 * mention of Spokbot. Diagnosis, in utils/teamPackageAssembly.js:
 *  (1) no rule extracts a claimed artifact path from a leg's prose
 *      or asks whether a successful fileWrite receipt for that
 *      exact path — or, at assembly, the file itself — backs it;
 *  (2) isOffSubjectDraft judges only judged artifact content (this
 *      leg had none) and isOffSubjectTextLeg requires the leg's OWN
 *      task text, which the live relay shape does not record, so
 *      drafting prose about another product drew no judgement.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly (a) verifies artifact claims against ok
 * fileWrite receipts for the exact claimed path plus the optional
 * assembly-time existence check, and (b) subject-judges drafting
 * prose with concentrated relevance against the leg's own task
 * text, falling back to the assembly task text. Guards AC-c,
 * AC-i and AC-j pin the stays-usable / no-judgement shapes and
 * are green by design.
 *
 * AC-a a claimed written-file path is extracted exactly.
 * AC-b a claim with no fileWrite receipt is not usable.
 * AC-c an ok fileWrite receipt for the exact path backs the claim.
 * AC-d a fileWrite receipt for a different path backs nothing.
 * AC-e a failed fileWrite receipt for the claimed path backs nothing.
 * AC-f at assembly the claimed file must exist when a checker is given.
 * AC-g an unbacked-claim leg assembles as a gap, claim not in package.
 * AC-h drafting prose about a different product (live shape, no own
 *      task text) is not usable against the assembly task text.
 * AC-i on-subject drafting prose with no artifact stays usable.
 * AC-j a non-drafting leg with no claim is not judged by these rules.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
  extractArtifactClaims,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager for Spokbot from idea to reviewed draft by Friday.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

const CCO_TASK = 'Produce the actual draft text for the launch one-pager for Spokbot, the open-source self-hosted agent crew.';

const CLAIMED_PATH = 'slice2/team/one-pager-drafting.txt';

// On-subject drafting prose: its second sentence alone carries
// spokbot / open / source / self / hosted / crew, so concentrated
// relevance passes — only the artifact-claim rule can judge the
// claim variants built on it.
const CCO_PROSE = `Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own.`;

const CCO_CLAIMING = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `${CCO_PROSE} File written to disk at path '${CLAIMED_PATH}'.`,
  receipts: [],
};

const CCO_BACKED = {
  ...CCO_CLAIMING,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CLAIMED_PATH } }],
};

const CCO_WRONG_PATH = {
  ...CCO_CLAIMING,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: 'slice2/team/one-pager-positioning.txt' } }],
};

const CCO_FAILED_WRITE = {
  ...CCO_CLAIMING,
  receipts: [{ tool: 'fileWrite', status: 'error', argsSummary: { path: CLAIMED_PATH } }],
};

// The re-run 20 shape, isolated: the live relay shape records no
// task text of its own on the sub-result, and the prose's overlap
// with the task (launch / one-pager / draft) is scattered one term
// per sentence while its substance is another product entirely.
const CCO_OFF_SUBJECT_LIVE = {
  agentId: 'cco', role: 'drafting',
  result: {
    completed: true,
    response: 'Introducing Customer Service AI, a customer-feedback platform for support teams. Our launch brings happier ticket queues to every help desk. This one-pager covers pricing tiers for support managers. The draft closes with a call to action for a free trial.',
    toolResults: [],
  },
};

const CMO_ON_SUBJECT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: 'Produce positioning for sysadmins and CIOs for the launch one-pager.',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};

describe('US-183 artifact-claim verification + drafting relevance', () => {
  test('AC-a a claimed written-file path is extracted exactly', () => {
    expect(typeof extractArtifactClaims).toBe('function');
    expect(extractArtifactClaims(CCO_CLAIMING.text)).toEqual([CLAIMED_PATH]);
    expect(extractArtifactClaims(CCO_PROSE)).toEqual([]);
  });

  test('AC-b a claim with no fileWrite receipt is not usable', () => {
    expect(isUsableSubResult(CCO_CLAIMING, { taskText: TASK })).toBe(false);
  });

  test('AC-c an ok fileWrite receipt for the exact path backs the claim', () => {
    expect(isUsableSubResult(CCO_BACKED, { taskText: TASK })).toBe(true);
  });

  test('AC-d a fileWrite receipt for a different path backs nothing', () => {
    expect(isUsableSubResult(CCO_WRONG_PATH, { taskText: TASK })).toBe(false);
  });

  test('AC-e a failed fileWrite receipt for the claimed path backs nothing', () => {
    expect(isUsableSubResult(CCO_FAILED_WRITE, { taskText: TASK })).toBe(false);
  });

  test('AC-f at assembly the claimed file must exist when a checker is given', () => {
    expect(isUsableSubResult(CCO_BACKED, { taskText: TASK, artifactExists: () => false })).toBe(false);
    expect(isUsableSubResult(CCO_BACKED, { taskText: TASK, artifactExists: (p) => p === CLAIMED_PATH })).toBe(true);
  });

  test('AC-g an unbacked-claim leg assembles as a gap, claim not in package', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CCO_CLAIMING],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cco');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cco');
    expect(pkg.text).not.toContain(CLAIMED_PATH);
    expect(pkg.text).not.toContain('Customer Service AI');
  });

  test('AC-h drafting prose about a different product (live shape) is not usable', () => {
    expect(isUsableSubResult(CCO_OFF_SUBJECT_LIVE, { taskText: TASK })).toBe(false);
  });

  test('AC-i on-subject drafting prose with no artifact stays usable', () => {
    const leg = {
      agentId: 'cco', role: 'drafting', status: 'completed',
      taskText: CCO_TASK,
      text: CCO_PROSE,
      receipts: [],
    };
    expect(isUsableSubResult(leg, { taskText: TASK })).toBe(true);
  });

  test('AC-j a non-drafting leg with no claim is not judged by these rules', () => {
    expect(isUsableSubResult(CMO_ON_SUBJECT, { taskText: TASK })).toBe(true);
  });
});
