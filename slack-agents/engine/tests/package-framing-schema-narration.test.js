/**
 * package present-tense framing + tool-schema narration judging
 * (US-FW-133 / US-213, Gate 3).
 *
 * Origin: R-CEO-2 re-run 27 scored FAIL on plan §2 (2026-12-13
 * 13:20 driver run). US-212's diary shape did not recur; two
 * included legs were defective:
 *
 * (a) The CCO drafting leg was INCLUDED on a claim-shaped leg
 *     text, and its file (verbatim below, 336 bytes, read back
 *     from the staging sandbox) only describes the draft in the
 *     PRESENT TENSE: "It's a high-level overview of the project…
 *     It includes an executive summary, project goals, key
 *     features, timelines, and budget breakdown. The draft will
 *     be reviewed by the team on Friday." US-211's
 *     descriptive-framing rule requires modal "should cover /
 *     include / be" phrasing, so the same defect in a different
 *     tense passed every judge. No draft body, none of the task's
 *     pain points.
 *
 * (b) The CMO messaging leg was INCLUDED and the package quoted
 *     its returned text as the positioning contribution — but
 *     that text (verbatim below, read back from the re-run 27
 *     Slack thread, package ts 1797187422.306469) is tool-schema
 *     narration: "I have attached the schema for the fileWrite
 *     tool… I will then write the fileWrite call directly without
 *     additional tool calls or results as text." In the
 *     completing cycle the leg produced no fileWrite (allowed as
 *     a text-only memory answer); the genuine messaging file on
 *     disk came from an earlier cycle. No current rule judges a
 *     leg text that is about the tooling instead of the work.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly's framing-only judgement also recognizes
 * the present-tense descriptive shape (same reason
 * 'artifact_framing_only', US-211 extension) and isUsableSubResult
 * also recognizes tool-schema narration in a leg's returned text:
 *
 * FS-a the re-run 27 drafting file, via a claim-shaped leg text,
 *      is artifact_framing_only at leg completion.
 * FS-b applyLegJudgement records status failed + error =
 *      artifact_framing_only, preserving text and receipts.
 * FS-c the applied leg assembles as a failed gap; the package is
 *      incomplete; the descriptive text is not package content.
 * FS-d isUsableSubResult: substantive prose, NO artifact claim,
 *      re-run 27 judged content — not usable.
 * FS-e the present-tense framing judgement fires with no task
 *      text.
 * FS-f guard: a genuine draft body (headline, subject terms,
 *      pain points) plus ONE present-tense descriptive sentence
 *      about the artifact completes with reason null and is
 *      usable.
 * FS-g guard: present-tense descriptive sentences about the
 *      PRODUCT ("Spokbot includes…", "It is open source…") in a
 *      genuine draft body complete with reason null.
 * FS-h guard: present-tense descriptive prose with NO judged
 *      artifact content gets no judgement from this story.
 * FS-i the re-run 27 CMO schema-narration leg text is not
 *      usable.
 * FS-j the CMO leg assembles as an 'unusable' gap; the package
 *      is incomplete; the schema text is not package content.
 * FS-k the CMO leg is not usable with no task text supplied.
 * FS-l guard: a genuine messaging leg whose text mentions a tool
 *      by name inside one substantive sentence is usable.
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
  judgeLegArtifact,
  applyLegJudgement,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager for Spokbot from idea to reviewed draft by Friday.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

const CCO_TASK = 'Produce the actual draft text for the launch one-pager for Spokbot, the open-source self-hosted agent crew, for sysadmins and CIOs whose pain points are vendor lock-in, data leaving their network, black-box cloud agents, and forced model choices.';
const CCO_PATH = 'slice2/team/one-pager-drafting.txt';

const CMO_TASK = 'Decide the messaging and positioning for the launch one-pager for Spokbot, the open-source self-hosted agent crew, for sysadmins and CIOs whose pain points are vendor lock-in, data leaving their network, black-box cloud agents, and forced model choices.';

// The re-run 27 drafting file, verbatim (read back from the
// staging sandbox, 336 bytes, no trailing newline).
const DRAFTING_FILE_R27 = `Here's the draft for the one-pager. It's a high-level overview of the project, highlighting key points and milestones. It's concise and easy to read, designed to be reviewed by stakeholders. It includes an executive summary, project goals, key features, timelines, and budget breakdown. The draft will be reviewed by the team on Friday.`;

// The re-run 27 CCO leg in the test shape: its reply is the claim
// sentence (the live leg text was "I have written the draft for
// the one-pager to the file located at `slice2/team/one-pager-
// drafting.txt`. This file has now been saved in the sandbox.");
// the file's content rides the fileWrite receipt (write-time
// content, per US-FW-090/US-170).
const CCO_LEG_R27 = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R27 } }],
};

// FS-d shape: substantive genuine prose, NO artifact claim in the
// text, but the file it wrote is the re-run 27 drafting file.
const CCO_PROSE_R27_FILE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R27 } }],
};

const GENUINE_BODY = 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim.';

// Guard FS-f: a genuine draft body with ONE present-tense
// descriptive sentence about the artifact.
const GENUINE_WITH_ONE_DESCRIPTIVE_PRESENT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `${GENUINE_BODY} It includes a short section on setup costs.` },
  }],
};

// Guard FS-g: a genuine draft body whose present-tense descriptive
// sentences describe the PRODUCT, not the artifact.
const GENUINE_PRODUCT_PRESENT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: {
      path: CCO_PATH,
      content: 'Spokbot includes a local-first model router and a crew you can inspect end to end. It is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, with no vendor lock-in.',
    },
  }],
};

// Guard FS-h: present-tense descriptive prose, no judged artifact
// content at all.
const CCO_PROSE_ONLY_DESCRIPTIVE_PRESENT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'It is a high-level overview of the launch for sysadmins and CIOs. It includes the vendor lock-in and data points for the one-pager.',
  receipts: [],
};

// The re-run 27 CMO leg, verbatim (read back from the re-run 27
// Slack thread — the package section and the CMO sub-reply carry
// this exact text). No receipts, no judged artifact content: in
// the completing cycle the leg was a text-only memory answer.
const CMO_LEG_R27 = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: 'Responding as requested, I have attached the schema for the fileWrite tool. Your next step should involve writing a file to the agent sandbox with the specified path and content. The file will be named "one-pager-messaging.txt" in the sandbox. I will then write the fileWrite call directly without additional tool calls or results as text.',
  receipts: [],
};

// Guard FS-l: genuine messaging work whose text mentions a tool
// by name inside one substantive sentence.
const CMO_GENUINE_WITH_TOOL_MENTION = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: 'Messaging decision for the launch one-pager: speak to sysadmins and CIOs about vendor lock-in and data leaving their network. Spokbot is the open-source, self-hosted crew they own outright, running the model they choose — the positioning even names the fileWrite tool as an example of an inspectable, local tool in the crew kit, because a black-box cloud agent is the thing they are done with.',
  receipts: [],
};

describe('US-213 present-tense framing + tool-schema narration judging', () => {
  test('FS-a the re-run 27 drafting file is artifact_framing_only at leg completion', () => {
    expect(judgeLegArtifact(CCO_LEG_R27, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'artifact_framing_only' });
  });

  test('FS-b applyLegJudgement records failed + artifact_framing_only and preserves the leg', () => {
    const applied = applyLegJudgement(CCO_LEG_R27, { taskText: TASK });
    expect(applied.status).toBe('failed');
    expect(applied.error).toBe('artifact_framing_only');
    expect(applied.text).toBe(CCO_LEG_R27.text);
    expect(applied.agentId).toBe('cco');
    expect(applied.receipts).toEqual(CCO_LEG_R27.receipts);
  });

  test('FS-c the applied leg assembles as a failed gap and its descriptive text is not package content', () => {
    const applied = applyLegJudgement(CCO_LEG_R27, { taskText: TASK });
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [applied],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cco');
    const gap = pkg.gaps.find((g) => g.agentId === 'cco');
    expect(gap).toBeTruthy();
    expect(gap.reason).toBe('failed');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('executive summary, project goals');
  });

  test('FS-d present-tense framing judged content is unusable even with substantive prose and no artifact claim', () => {
    expect(isUsableSubResult(CCO_PROSE_R27_FILE, { taskText: TASK })).toBe(false);
  });

  test('FS-e the present-tense framing judgement fires with no task text at all', () => {
    const noTask = { ...CCO_LEG_R27 };
    delete noTask.taskText;
    expect(judgeLegArtifact(noTask)).toEqual({ complete: false, reason: 'artifact_framing_only' });
  });

  test('FS-f a genuine draft with one present-tense descriptive sentence completes and is usable', () => {
    expect(judgeLegArtifact(GENUINE_WITH_ONE_DESCRIPTIVE_PRESENT, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
    expect(isUsableSubResult(GENUINE_WITH_ONE_DESCRIPTIVE_PRESENT, { taskText: TASK })).toBe(true);
  });

  test('FS-g present-tense descriptions of the product in a genuine draft complete with reason null', () => {
    expect(judgeLegArtifact(GENUINE_PRODUCT_PRESENT, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('FS-h present-tense descriptive prose with no judged artifact content gets no judgement', () => {
    expect(judgeLegArtifact(CCO_PROSE_ONLY_DESCRIPTIVE_PRESENT, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('FS-i the re-run 27 CMO tool-schema narration leg text is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_R27, { taskText: TASK })).toBe(false);
  });

  test('FS-j the CMO schema-narration leg assembles as an unusable gap and its text is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_R27],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    const gap = pkg.gaps.find((g) => g.agentId === 'cmo');
    expect(gap).toBeTruthy();
    expect(gap.reason).toBe('unusable');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('attached the schema for the fileWrite tool');
  });

  test('FS-k the CMO schema-narration leg is not usable with no task text supplied', () => {
    expect(isUsableSubResult(CMO_LEG_R27)).toBe(false);
  });

  test('FS-l a genuine messaging leg that merely mentions a tool name is usable', () => {
    expect(isUsableSubResult(CMO_GENUINE_WITH_TOOL_MENTION, { taskText: TASK })).toBe(true);
  });
});
