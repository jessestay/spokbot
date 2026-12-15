/**
 * package descriptive-framing artifact judging (US-FW-131 / US-211, Gate 3).
 *
 * Origin: R-CEO-2 re-run 25 scored FAIL on plan §2 (2026-12-12
 * 19:20 driver run). US-210's assembly side was live-proven — the
 * defective research and messaging legs assembled as gaps — but the
 * drafting leg was INCLUDED on a file that only describes what the
 * draft should cover (verbatim below, 646 bytes, read back from the
 * staging sandbox): "The one-pager should cover all the key points…
 * It should also include any specific deadlines… The tone should be
 * professional yet engaging… The draft should be concise…" No
 * headline, no draft body, no Spokbot content, none of the task's
 * pain points. The shape is neither framing/review-claim-only
 * (US-173: the descriptive sentences are neither), nor narration,
 * nor subject-free (it echoes the request's own words), so every
 * current judge passed it.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly's framing-only judgement (judgeLegArtifact /
 * applyLegJudgement / isUsableSubResult wiring, US-210) also
 * recognizes the descriptive-framing shape:
 *
 * DF-a the re-run 25 drafting file judged at completion is
 *      artifact_framing_only.
 * DF-b applyLegJudgement records status failed + error =
 *      artifact_framing_only, preserving text and receipts.
 * DF-c the applied leg assembles as a gap with reason 'failed';
 *      the package is incomplete; the "should cover" text is not
 *      package content.
 * DF-d isUsableSubResult: substantive prose, NO artifact claim,
 *      re-run 25 judged content — not usable.
 * DF-e the descriptive-framing judgement fires with no task text.
 * DF-f guard: a genuine draft body (headline, subject terms, pain
 *      points) plus ONE descriptive "should" sentence completes
 *      with reason null and is usable.
 * DF-g guard: "should" sentences that are product claims ("Your
 *      data should never leave your network") in a genuine draft
 *      body complete with reason null.
 * DF-h guard: descriptive prose with NO judged artifact content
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

// The re-run 25 drafting file, verbatim (read back from the staging
// sandbox, 646 bytes).
const DRAFTING_FILE_R25 = `Here's the actual draft text for the one-pager. Working from the original request: "Take the launch one-pager from idea to reviewed draft by Friday." The one-pager should cover all the key points and details needed for the launch, including a clear overview of the product, its benefits, the target audience, and the marketing strategy. It should also include any specific deadlines or milestones for the launch preparation. The tone should be professional yet engaging, setting the right expectations for the upcoming event. The draft should be concise and to-the-point, suitable for the audience and stakeholders involved in the launch process.`;

// The re-run 25 CCO leg in the test shape: its reply is the claim
// sentence; the file's content rides the fileWrite receipt
// (write-time content, per US-FW-090/US-170).
const CCO_LEG_R25 = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R25 } }],
};

// DF-d shape: substantive genuine prose, NO artifact claim in the
// text, but the file it wrote is the re-run 25 descriptive file.
const CCO_PROSE_R25_FILE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R25 } }],
};

// Guard DF-f: a genuine draft body — headline, subject terms, pain
// points — with ONE descriptive sentence about the artifact.
const GENUINE_WITH_ONE_DESCRIPTIVE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: {
      path: CCO_PATH,
      content: 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim. The one-pager should be printed on a single page.',
    },
  }],
};

// Guard DF-g: a genuine draft body whose "should" sentences are
// product claims about the reader and their data, not descriptions
// of what the artifact should contain.
const GENUINE_PRODUCT_SHOULD = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: {
      path: CCO_PATH,
      content: 'Your agent crew should work for you, not for a vendor. Your data should never leave your network, and your team should choose its own model. Spokbot is the open-source, self-hosted crew for sysadmins and CIOs who are done with vendor lock-in and black-box cloud agents: inspect it, own it, run it on machines you control.',
    },
  }],
};

// Guard DF-h: descriptive prose, no judged artifact content at all.
const CCO_PROSE_ONLY_DESCRIPTIVE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'The one-pager should cover vendor lock-in and data leaving the network. It should also include the launch milestones for sysadmins and CIOs.',
  receipts: [],
};

describe('US-211 descriptive-framing artifact judging', () => {
  test('DF-a the re-run 25 drafting file is artifact_framing_only at leg completion', () => {
    expect(judgeLegArtifact(CCO_LEG_R25, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'artifact_framing_only' });
  });

  test('DF-b applyLegJudgement records failed + artifact_framing_only and preserves the leg', () => {
    const applied = applyLegJudgement(CCO_LEG_R25, { taskText: TASK });
    expect(applied.status).toBe('failed');
    expect(applied.error).toBe('artifact_framing_only');
    expect(applied.text).toBe(CCO_LEG_R25.text);
    expect(applied.agentId).toBe('cco');
    expect(applied.receipts).toEqual(CCO_LEG_R25.receipts);
  });

  test('DF-c the applied leg assembles as a failed gap and its descriptive text is not package content', () => {
    const applied = applyLegJudgement(CCO_LEG_R25, { taskText: TASK });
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
    expect(pkg.text).not.toContain('should cover all the key points');
  });

  test('DF-d descriptive-framing judged content is unusable even with substantive prose and no artifact claim', () => {
    expect(isUsableSubResult(CCO_PROSE_R25_FILE, { taskText: TASK })).toBe(false);
  });

  test('DF-e the descriptive-framing judgement fires with no task text at all', () => {
    const noTask = { ...CCO_LEG_R25 };
    delete noTask.taskText;
    expect(judgeLegArtifact(noTask)).toEqual({ complete: false, reason: 'artifact_framing_only' });
  });

  test('DF-f a genuine draft with one descriptive sentence completes and is usable', () => {
    expect(judgeLegArtifact(GENUINE_WITH_ONE_DESCRIPTIVE, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
    expect(isUsableSubResult(GENUINE_WITH_ONE_DESCRIPTIVE, { taskText: TASK })).toBe(true);
  });

  test('DF-g product-claim "should" sentences in a genuine draft complete with reason null', () => {
    expect(judgeLegArtifact(GENUINE_PRODUCT_SHOULD, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('DF-h descriptive prose with no judged artifact content gets no judgement', () => {
    expect(judgeLegArtifact(CCO_PROSE_ONLY_DESCRIPTIVE, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });
});
