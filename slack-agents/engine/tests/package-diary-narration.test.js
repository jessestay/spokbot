/**
 * package diary-narration artifact judging (US-FW-132 / US-212, Gate 3).
 *
 * Origin: R-CEO-2 re-run 26 scored FAIL on plan §2 (2026-12-13
 * 03:20 driver run). US-211's descriptive-framing shape did not
 * recur; the included CCO drafting leg's file (verbatim below,
 * 1,311 bytes, read back from the staging sandbox) is a diary
 * entry: a "✅ Awaiting Jesse's approval" review/approval claim,
 * first-person scene-setting and recollection, abstract
 * descriptions of the draft's tone and notes, and a closing claim
 * that the draft is "attached as one-pager-drafting.txt" — the
 * file claims to attach itself. No draft body, none of the task's
 * pain points. The US-209 narration proportion barely touches its
 * sentences (recollection / abstract self-description / feedback
 * solicitation are not in the pattern lists), and the framing,
 * descriptive-framing, and subject judges all pass it, so the
 * package shipped a diary entry instead of a draft.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly's leg-completion judgement (judgeLegArtifact
 * / applyLegJudgement / isUsableSubResult wiring, US-210) also
 * recognizes the diary-narration shape with the new reason
 * 'artifact_narration_diary':
 *
 * DN-a the re-run 26 drafting file judged at completion is
 *      artifact_narration_diary.
 * DN-b applyLegJudgement records status failed + error =
 *      artifact_narration_diary, preserving text and receipts.
 * DN-c the applied leg assembles as a gap with reason 'failed';
 *      the package is incomplete; the diary text is not package
 *      content.
 * DN-d isUsableSubResult: substantive prose, NO artifact claim,
 *      re-run 26 judged content — not usable.
 * DN-e the diary-narration judgement fires with no task text.
 * DN-f guard: a genuine draft body (headline, subject terms, pain
 *      points) plus ONE diary sentence completes with reason null
 *      and is usable.
 * DN-g guard: a genuine draft body headed by an approval status
 *      line completes with reason null.
 * DN-h guard: a genuine draft body with ONE abstract-description
 *      sentence about the draft completes with reason null.
 * DN-i guard: diary-style prose with NO judged artifact content
 *      gets no judgement from this story.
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

// The re-run 26 drafting file, verbatim (read back from the staging
// sandbox, 1,311 bytes).
const DRAFTING_FILE_R26 = `✅ Awaiting Jesse's approval.

I'm writing this from my desk. Not figuratively — literally from my desk. It's been a busy week, and I've got a few drafts to get through.

I remember back in March when we first heard about the launch one-pager. It was a bit of a challenge, as we had to take the vague request and turn it into something concrete and actionable. The original request was quite broad, but I'm happy to have settled on a clear and concise direction.

Let's dive into the draft itself. The tone is professional and to-the-point, with a focus on clarity and brevity. I've tried to encapsulate all the key points in a few succinct paragraphs. I've also made sure to highlight the most critical information and any important dates or milestones that we need to keep track of.

I've also included a few notes throughout the draft to help guide the review process. These notes will be shared with the relevant stakeholders to ensure alignment on the key elements of the one-pager.

I'm confident that this draft meets the requirements and will be a valuable resource for our team during the review process. I've attached the draft as one-pager-drafting.txt for your reference.

Let me know if you have any questions or if there are any changes you'd like to make. I'm looking forward to your feedback.
`;

// The re-run 26 CCO leg in the test shape: its reply is the claim
// sentence; the file's content rides the fileWrite receipt
// (write-time content, per US-FW-090/US-170).
const CCO_LEG_R26 = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R26 } }],
};

// DN-d shape: substantive genuine prose, NO artifact claim in the
// text, but the file it wrote is the re-run 26 diary file.
const CCO_PROSE_R26_FILE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R26 } }],
};

const GENUINE_BODY = 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim.';

// Guard DN-f: a genuine draft body with ONE diary sentence.
const GENUINE_WITH_ONE_DIARY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `I'm writing this from my desk. ${GENUINE_BODY}` },
  }],
};

// Guard DN-g: a genuine draft body headed by an approval status line.
const GENUINE_WITH_APPROVAL_HEADER = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `Awaiting Jesse's approval. ${GENUINE_BODY}` },
  }],
};

// Guard DN-h: a genuine draft body with ONE abstract-description
// sentence about the draft.
const GENUINE_WITH_ONE_ABSTRACT = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `${GENUINE_BODY} The tone is professional and to-the-point.` },
  }],
};

// Guard DN-i: diary-style prose, no judged artifact content at all.
const CCO_PROSE_ONLY_DIARY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'I am writing this from my desk and I remember back in March when we first heard about the launch one-pager for Spokbot and its vendor lock-in pain points for sysadmins.',
  receipts: [],
};

describe('US-212 diary-narration artifact judging', () => {
  test('DN-a the re-run 26 drafting file is artifact_narration_diary at leg completion', () => {
    expect(judgeLegArtifact(CCO_LEG_R26, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'artifact_narration_diary' });
  });

  test('DN-b applyLegJudgement records failed + artifact_narration_diary and preserves the leg', () => {
    const applied = applyLegJudgement(CCO_LEG_R26, { taskText: TASK });
    expect(applied.status).toBe('failed');
    expect(applied.error).toBe('artifact_narration_diary');
    expect(applied.text).toBe(CCO_LEG_R26.text);
    expect(applied.agentId).toBe('cco');
    expect(applied.receipts).toEqual(CCO_LEG_R26.receipts);
  });

  test('DN-c the applied leg assembles as a failed gap and its diary text is not package content', () => {
    const applied = applyLegJudgement(CCO_LEG_R26, { taskText: TASK });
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
    expect(pkg.text).not.toContain("Awaiting Jesse's approval");
  });

  test('DN-d diary-narration judged content is unusable even with substantive prose and no artifact claim', () => {
    expect(isUsableSubResult(CCO_PROSE_R26_FILE, { taskText: TASK })).toBe(false);
  });

  test('DN-e the diary-narration judgement fires with no task text at all', () => {
    const noTask = { ...CCO_LEG_R26 };
    delete noTask.taskText;
    expect(judgeLegArtifact(noTask)).toEqual({ complete: false, reason: 'artifact_narration_diary' });
  });

  test('DN-f a genuine draft with one diary sentence completes and is usable', () => {
    expect(judgeLegArtifact(GENUINE_WITH_ONE_DIARY, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
    expect(isUsableSubResult(GENUINE_WITH_ONE_DIARY, { taskText: TASK })).toBe(true);
  });

  test('DN-g an approval status line over a genuine draft completes with reason null', () => {
    expect(judgeLegArtifact(GENUINE_WITH_APPROVAL_HEADER, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('DN-h one abstract-description sentence in a genuine draft completes with reason null', () => {
    expect(judgeLegArtifact(GENUINE_WITH_ONE_ABSTRACT, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('DN-i diary-style prose with no judged artifact content gets no judgement', () => {
    expect(judgeLegArtifact(CCO_PROSE_ONLY_DIARY, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });
});
