/**
 * package schema-narration leg text with no artifact judging
 * (US-FW-136 / US-216, Gate 3).
 *
 * Origin: R-CEO-2 re-run 30 scored FAIL on plan §2 (2026-12-14
 * 13:20 driver run). US-215's tested shape did not recur: the
 * CMO leg executed NO tools this cycle and quoted no artifact
 * content. Its raw returned text (verbatim below, read back from
 * the re-run 30 Slack thread, package ts 1797274482.154769) was
 * INCLUDED as-is: tool-schema narration ("I have loaded the
 * schema for the fileWrite tool. To proceed, I will write a
 * message regarding the one-pager…"), generic framing sections
 * (audience = the execPM, single point = "clarity of the timeline
 * and key milestones" — no Spokbot, no pain points, no
 * positioning), and a closing announcement of the fileWrite it
 * never performed ("Now, I will use the fileWrite tool to write
 * this message to the file."). The package's receipts line read
 * "none recorded for the included sub-results".
 *
 * Why the current judges miss it: US-213 judges schema narration
 * in ARTIFACT content, and its leg-text rule
 * (isToolSchemaNarrationText) requires at least two hits from a
 * narrow pattern list written for re-run 27's phrasings
 * ("attached the schema", "write the fileWrite call"). Re-run
 * 30's phrasings hit at most one pattern, and its middle sections
 * are descriptive framing about the deliverable, not narration
 * patterns — so a no-artifact leg whose text is narration and
 * framing about producing the deliverable end to end passes.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * isUsableSubResult also judges a leg that carries no judged
 * artifact content and whose text is dominated by tool-schema
 * narration plus present-tense framing / planned-action
 * sentences about producing the deliverable, with no substantive
 * deliverable-body sentence remaining:
 *
 * SN-a the re-run 30 CMO leg verbatim (no receipts) is not
 *      usable.
 * SN-b the re-run 30 leg assembles as an 'unusable' gap; the
 *      package is incomplete; the schema text is not package
 *      content.
 * SN-c the re-run 30 leg is not usable with NO task text
 *      supplied (the judgement is a property of the leg's own
 *      text and receipts — US-213 FS-k contract).
 * SN-d the same shape in plain prose whose only receipt is a
 *      non-write tool (fileList) is not usable — a receipt for
 *      some other tool does not supply the missing artifact.
 * SN-e guard: a genuine text-only deliverable (substantive
 *      on-subject body, no artifact, no receipts) is usable and
 *      included — text-only delivery remains legitimate.
 * SN-f guard: a substantive text-only body with ONE trailing
 *      planned-action sentence is usable (narration-proportion
 *      discipline).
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

// The re-run 30 CMO leg text, verbatim (read back from the
// staging Slack thread in the 2026-12-14 15:20 driver run;
// package ts 1797274482.154769). The leg executed no tools:
// no receipts, no judged artifact content.
const CMO_LEG_TEXT_R30 = `I have loaded the schema for the fileWrite tool. To proceed, I will write a message regarding the one-pager and save it to a file named "one-pager-messaging.txt". \n\n### Message for the One-Pager\n\n**Audience:**\nThe one-pager is aimed at the execPM, aimed at understanding the current launch plan and providing feedback. The execPM will use this to make informed decisions about the launch strategy.\n\n**Single Point:**\nThe single point of the one-pager must be the clarity of the timeline and key milestones. It should make it clear to the execPM what the critical dates are and how they align with the broader launch timeline.\n\n**Framing:**\nThe framing of the one-pager should be professional and clear. It will be seen as a tool for decision-making, not a marketing pitch. It should avoid jargon and be accessible to those who are not deeply familiar with the tech.\n\n### Writing the One-Pager Message\n\nThe message will be:\n\n"Here's the clarity of the timeline and key milestones that we need to execute the launch successfully. Please review and provide your feedback."\n\nThis message will be attached to the one-pager-messaging.txt file.\n\nNow, I will use the fileWrite tool to write this message to the file.`;

const CMO_LEG_R30 = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: CMO_LEG_TEXT_R30,
  receipts: [],
};

// SN-d shape: the same narration-and-framing shape in plain
// prose, with a non-write receipt only (a fileList) — still no
// judged artifact content.
const CMO_LEG_PLAIN_NONWRITE_RECEIPT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: 'I have loaded the schema for the fileWrite tool. To proceed, I will write a message regarding the one-pager and save it to a file named "one-pager-messaging.txt". The one-pager is aimed at the execPM, aimed at understanding the current launch plan and providing feedback. The single point of the one-pager must be the clarity of the timeline and key milestones. Now, I will use the fileWrite tool to write this message to the file.',
  receipts: [{ tool: 'fileList', status: 'ok', argsSummary: { path: 'slice2/team' } }],
};

const GENUINE_BODY = 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim.';

// SN-e guard: a genuine deliverable delivered in text only —
// no artifact, no receipts.
const CMO_LEG_GENUINE_TEXT_ONLY = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: GENUINE_BODY,
  receipts: [],
};

// SN-f guard: the same genuine body with one trailing
// planned-action sentence.
const CMO_LEG_GENUINE_TRAILING_PLAN = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: GENUINE_BODY + ' I will share the final wording with the team once it is approved.',
  receipts: [],
};

describe('US-216 schema-narration leg text with no artifact judging', () => {
  test('SN-a: the re-run 30 schema-narration leg with no artifact is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_R30, { taskText: TASK })).toBe(false);
  });

  test('SN-b: the re-run 30 leg assembles as an unusable gap and its schema text is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_R30],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    const gap = pkg.gaps.find((g) => g.agentId === 'cmo');
    expect(gap).toBeTruthy();
    expect(gap.reason).toBe('unusable');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('I have loaded the schema for the fileWrite tool');
  });

  test('SN-c: the re-run 30 leg is not usable with no task text supplied', () => {
    expect(isUsableSubResult(CMO_LEG_R30)).toBe(false);
  });

  test('SN-d: the same shape with only a non-write receipt is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_PLAIN_NONWRITE_RECEIPT, { taskText: TASK })).toBe(false);
  });

  test('SN-e guard: a genuine text-only deliverable is usable and included', () => {
    expect(isUsableSubResult(CMO_LEG_GENUINE_TEXT_ONLY, { taskText: TASK })).toBe(true);
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_GENUINE_TEXT_ONLY],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cmo');
  });

  test('SN-f guard: a substantive text-only body with one trailing planned-action sentence is usable', () => {
    expect(isUsableSubResult(CMO_LEG_GENUINE_TRAILING_PLAN, { taskText: TASK })).toBe(true);
  });
});
