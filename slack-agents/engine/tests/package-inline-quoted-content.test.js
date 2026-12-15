/**
 * package inline-quoted generic content judging
 * (US-FW-135 / US-215, Gate 3).
 *
 * Origin: R-CEO-2 re-run 29 scored FAIL on plan §2 (2026-12-14
 * 05:20 driver run). US-214's diary half was live-proven (the
 * drafting artifact assembled as a gap), but the package's only
 * included leg was the CMO leg, whose file (verbatim below,
 * rewritten in re-run 29, 130 bytes, read back in the 05:20 run)
 * is two generic deadline sentences with no Spokbot, no pain
 * points, and no positioning. The leg quoted that content inline
 * in its package text, so it assembled on the quoted content, not
 * on a claim — and US-214's strict distinctive-subject check
 * (claimContentIsOnSubject) fires only for claim-only texts,
 * while the looser artifact overlap rule counts the generic
 * deliverable vocabulary (launch, one-pager, reviewed, Friday)
 * as on-subject.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * isUsableSubResult also judges a leg that quotes its judged
 * artifact content inline: when a task text is supplied, the
 * quoted content must pass the US-214 distinctive-subject
 * standard (at least two distinctive subject terms of the task,
 * excluding generic deliverable and instruction vocabulary):
 *
 * IQ-a the re-run 29 CMO leg quoting its generic file inline is
 *      not usable.
 * IQ-b the re-run 29 leg assembles as an 'unusable' gap; the
 *      package is incomplete; the quoted generic text is not
 *      package content.
 * IQ-c a bare inline quote of the generic content (no framing
 *      or claim sentence) is not usable.
 * IQ-d a claim sentence mixed with the generic inline quote is
 *      not usable.
 * IQ-e guard: a leg quoting a genuine deliverable body inline
 *      (distinctive subject terms + pain points) is usable and
 *      included.
 * IQ-f guard: with NO task text supplied, the inline-quote
 *      subject judgement makes no judgement — the leg is judged
 *      by the other rules alone (WR-i task-scoped contract).
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager for Spokbot from idea to reviewed draft by Friday.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

const CMO_TASK = 'Decide the messaging and positioning for the launch one-pager for Spokbot, the open-source self-hosted agent crew, for sysadmins and CIOs whose pain points are vendor lock-in, data leaving their network, black-box cloud agents, and forced model choices.';
const CMO_PATH = 'slice2/team/one-pager-messaging.txt';

// The re-run 29 messaging file, verbatim (read back from the
// staging sandbox in the 2026-12-14 05:20 driver run, 130 bytes).
const MESSAGING_FILE_R29 = 'The launch one-pager should be reviewed by Friday. Timely communication and meeting deadlines are crucial for a successful launch.';

// IQ-a shape: the leg's returned text quotes the file's content
// inline (the re-run 29 package-text shape described in the
// 05:20 run's scoring: the included CMO leg quotes generic
// content inline).
const CMO_LEG_R29 = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: `Here is the messaging for the launch one-pager: ${MESSAGING_FILE_R29}`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH, content: MESSAGING_FILE_R29 } }],
};

// IQ-c shape: the returned text is only the inline quote itself.
const CMO_LEG_BARE_QUOTE = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: MESSAGING_FILE_R29,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH, content: MESSAGING_FILE_R29 } }],
};

// IQ-d shape: one claim sentence plus the inline generic quote.
const CMO_LEG_CLAIM_AND_QUOTE = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: `Your one-pager messaging has been drafted and saved. ${MESSAGING_FILE_R29}`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH, content: MESSAGING_FILE_R29 } }],
};

const GENUINE_BODY = 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim.';

// IQ-e guard: the leg quotes a genuine deliverable body inline.
const CMO_LEG_GENUINE_QUOTE = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: `Here is the messaging for the launch one-pager: ${GENUINE_BODY}`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH, content: GENUINE_BODY } }],
};

describe('US-215 inline-quoted generic content judging', () => {
  test('IQ-a: a leg quoting generic subject-free content inline is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_R29, { taskText: TASK })).toBe(false);
  });

  test('IQ-b: the re-run 29 leg assembles as an unusable gap and its quoted text is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_R29],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    const gap = pkg.gaps.find((g) => g.agentId === 'cmo');
    expect(gap).toBeTruthy();
    expect(gap.reason).toBe('unusable');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('Timely communication and meeting deadlines are crucial');
  });

  test('IQ-c: a bare inline quote of generic content is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_BARE_QUOTE, { taskText: TASK })).toBe(false);
  });

  test('IQ-d: a claim sentence around a generic inline quote does not cure it', () => {
    expect(isUsableSubResult(CMO_LEG_CLAIM_AND_QUOTE, { taskText: TASK })).toBe(false);
  });

  test('IQ-e guard: a leg quoting a genuine deliverable inline is usable and included', () => {
    expect(isUsableSubResult(CMO_LEG_GENUINE_QUOTE, { taskText: TASK })).toBe(true);
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_GENUINE_QUOTE],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cmo');
  });

  test('IQ-f guard: with no task text supplied, the inline-quote subject judgement makes no judgement', () => {
    expect(isUsableSubResult(CMO_LEG_R29)).toBe(true);
  });
});
