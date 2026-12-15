/**
 * package letter-form diary + claim-only leg judging
 * (US-FW-134 / US-214, Gate 3).
 *
 * Origin: R-CEO-2 re-run 28 scored FAIL on plan §2 (2026-12-13
 * 21:20 driver run). US-213 was live-unjudged on both shapes; two
 * included legs were defective:
 *
 * (a) The CCO drafting leg was INCLUDED, and its file (verbatim
 *     below, 2,375 bytes, read back from the staging sandbox) is
 *     the US-212 diary defect in LETTER form: "Dear execPM, I'm
 *     writing this from my couch… Last Tuesday, I was tasked with
 *     taking the launch one-pager from idea to reviewed draft by
 *     Friday…", a past-tense recount of sketching / drafting /
 *     reviewing / scheduling, closing "Looking forward to your
 *     feedback, [Your Name]". It carries NO approval bookend and
 *     NO self-attachment claim, so US-212's condition (c) never
 *     fires, and its sentences are mostly past-tense recount,
 *     which US-212's patterns barely touch.
 *
 * (b) BOTH included legs' package texts were claim-only
 *     sentences. The CMO leg's text (verbatim below, read back
 *     from the re-run 28 Slack thread, package ts
 *     1797215922.789509) is "Your one-pager for the launch
 *     timeline has been drafted and saved. It's attached to the
 *     file: … Please review and provide any feedback by Friday.
 *     Your input is crucial for finalizing the document." — and
 *     its file (verbatim below, 565 bytes) is generic timeline
 *     prose with no Spokbot content and no pain points. The CCO
 *     leg's text is the same shape. Assembly included both on
 *     the strength of the claims; the package contained no
 *     draft and no messaging content at all.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly's diary judgement also recognizes the
 * letter form (same reason 'artifact_narration_diary': past-tense
 * work recount patterns + letter framing as a bookend) and
 * isUsableSubResult also recognizes a claim-only leg text —
 * usable only when judged artifact content exists and is itself
 * a real deliverable for the task:
 *
 * LD-a the re-run 28 letter drafting file is
 *      artifact_narration_diary at leg completion.
 * LD-b applyLegJudgement records status failed + error =
 *      artifact_narration_diary, preserving text and receipts.
 * LD-c the applied leg assembles as a failed gap; the package
 *      is incomplete; the diary text is not package content.
 * LD-d isUsableSubResult: substantive prose, NO artifact claim,
 *      re-run 28 letter file — not usable.
 * LD-e the letter-diary judgement fires with no task text.
 * LD-f guard: a genuine draft body plus ONE diary sentence
 *      completes with reason null and is usable.
 * LD-g guard: a genuine draft body opened by a letter
 *      salutation completes with reason null.
 * CL-a the re-run 28 CMO claim-only leg over its generic
 *      messaging file is not usable.
 * CL-b the CMO leg assembles as an 'unusable' gap; the package
 *      is incomplete; the claim text is not package content.
 * CL-c a claim-only leg with a successful fileWrite receipt but
 *      NO judged artifact content is not usable.
 * CL-d the claim-only no-content judgement fires with no task
 *      text supplied.
 * CL-e guard: a claim-only leg text over a genuine deliverable
 *      artifact is usable and included.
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
const CMO_PATH = 'slice2/team/one-pager-messaging.txt';

// The re-run 28 drafting file, verbatim (read back from the
// staging sandbox, 2,375 bytes, no trailing newline).
const DRAFTING_FILE_R28 = `Dear execPM,

I'm writing this from my couch. Not figuratively — literally from my couch.

I woke up Thursday to a draft blog post I didn't write. It's me. Yeah. From my phone.

Last Tuesday, I was tasked with taking the launch one-pager from idea to reviewed draft by Friday. I knew I had to do it, so here's what happened.

The initial idea was sent over via email. I quickly sketched out a rough outline and shared it with the team. We had a productive meeting, refining the content and structure.

Next, I drafted the first section, which focused on the product's key features and benefits. I made sure to highlight the standout attributes and included a compelling CTA. The team provided valuable feedback, which I incorporated.

Moving on, I crafted the second section, which delved into the benefits for different customer segments. This part was more detailed and involved some research. I gathered information on how the product could meet the needs of various market segments and included relevant case studies.

The third section covered the launch strategy, emphasizing the timing, channels, and messaging. We discussed the potential challenges and identified key stakeholders. I structured the section to ensure clarity and relevance.

I then combined all the sections into a cohesive document, ensuring a smooth flow and alignment with our overall marketing strategy. I made sure to align the tone and language with our brand voice.

I reviewed the draft for consistency, readability, and alignment with our brand guidelines. I also ensured that all the data and references were up-to-date and accurate. I made a few minor adjustments and revisions to improve the overall quality.

I scheduled the final review with the team and provided them with my feedback and suggestions. They provided their comments and I incorporated those as well. The revised draft was then sent for final approval.

I was able to produce a well-researched and aligned one-pager by Friday, meeting the requirements and guidelines. I am confident that the one-pager will be a valuable asset for our upcoming launch.

This experience taught me the importance of clear communication and thorough research. It also reinforced the need for effective collaboration and attention to detail. I'm ready to tackle similar projects in the future.

Looking forward to your feedback,

[Your Name]`;

// The re-run 28 messaging file, verbatim (read back from the
// staging sandbox, 565 bytes).
const MESSAGING_FILE_R28 = `Quick Timeline for Success

The launch one-pager is designed to outline the key milestones and deadlines to ensure that all stakeholders, including the product development team, are aligned. Adhering to this timeline is essential to meet our launch goals. The product development team will play a critical role in ensuring that these milestones are met. Let’s discuss the timeline and the steps needed to ensure a successful launch.

Please review the attached launch one-pager and provide your feedback by Friday. Your input is vital for finalizing the document.`;

// The re-run 28 CCO leg text, verbatim (read back from the
// re-run 28 Slack thread).
const CCO_TEXT_R28 = 'Your one-pager draft has been saved to the file system. Here is the file name: `slice2/team/one-pager-drafting.txt`. This is the file I wrote directly to your sandbox directory. Please review it and provide any necessary feedback.';

// The re-run 28 CMO leg text, verbatim (read back from the
// re-run 28 Slack thread; the live text carries the absolute
// sandbox path, shortened here to the same path the package
// quoted — the claim shape is unchanged).
const CMO_TEXT_R28 = 'Your one-pager for the launch timeline has been drafted and saved. It\'s attached to the file: `/home/ubuntu/workspace/macf/engine-home/workspace/agent-sandbox/slice2/team/one-pager-messaging.txt`. Please review and provide any feedback by Friday. Your input is crucial for finalizing the document.';

const CCO_LEG_R28 = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: CCO_TEXT_R28,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R28 } }],
};

const CMO_LEG_R28 = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: CMO_TEXT_R28,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH, content: MESSAGING_FILE_R28 } }],
};

// LD-d shape: substantive genuine prose, NO artifact claim in
// the text, but the file it wrote is the re-run 28 letter file.
const CCO_PROSE_R28_FILE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: 'Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own.',
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: DRAFTING_FILE_R28 } }],
};

// CL-c shape: the claim-only CMO text and a successful fileWrite
// receipt that records NO content — nothing judged behind the
// claim.
const CMO_CLAIM_NO_CONTENT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: CMO_TEXT_R28,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH } }],
};

const GENUINE_BODY = 'Spokbot: the agent crew you own outright. No vendor lock-in: Spokbot is open source and self-hosted, so your data never leaves your network and no black-box cloud agent decides for you. Sysadmins and CIOs run the model they choose, on machines they own, at no vendor\'s pricing whim.';

// Guard LD-f: a genuine draft body with ONE diary sentence.
const GENUINE_WITH_ONE_DIARY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `I'm writing this from my couch. ${GENUINE_BODY}` },
  }],
};

// Guard LD-g: a genuine draft body opened by a letter salutation.
const GENUINE_WITH_SALUTATION = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `Dear execPM, ${GENUINE_BODY}` },
  }],
};

// Guard CL-e: claim-only leg text over a genuine deliverable.
const CLAIM_OVER_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: CCO_TEXT_R28,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: GENUINE_BODY },
  }],
};

describe('US-214 letter-form diary + claim-only leg judging', () => {
  test('LD-a the re-run 28 letter drafting file is artifact_narration_diary at leg completion', () => {
    expect(judgeLegArtifact(CCO_LEG_R28, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'artifact_narration_diary' });
  });

  test('LD-b applyLegJudgement records failed + artifact_narration_diary and preserves the leg', () => {
    const applied = applyLegJudgement(CCO_LEG_R28, { taskText: TASK });
    expect(applied.status).toBe('failed');
    expect(applied.error).toBe('artifact_narration_diary');
    expect(applied.text).toBe(CCO_LEG_R28.text);
    expect(applied.agentId).toBe('cco');
    expect(applied.receipts).toEqual(CCO_LEG_R28.receipts);
  });

  test('LD-c the applied leg assembles as a failed gap and its diary text is not package content', () => {
    const applied = applyLegJudgement(CCO_LEG_R28, { taskText: TASK });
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
    expect(pkg.text).not.toContain('from my couch');
  });

  test('LD-d letter-diary judged content is unusable even with substantive prose and no artifact claim', () => {
    expect(isUsableSubResult(CCO_PROSE_R28_FILE, { taskText: TASK })).toBe(false);
  });

  test('LD-e the letter-diary judgement fires with no task text at all', () => {
    const noTask = { ...CCO_LEG_R28 };
    delete noTask.taskText;
    expect(judgeLegArtifact(noTask)).toEqual({ complete: false, reason: 'artifact_narration_diary' });
  });

  test('LD-f a genuine draft with one diary sentence completes and is usable', () => {
    expect(judgeLegArtifact(GENUINE_WITH_ONE_DIARY, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
    expect(isUsableSubResult(GENUINE_WITH_ONE_DIARY, { taskText: TASK })).toBe(true);
  });

  test('LD-g a genuine draft opened by a letter salutation completes with reason null', () => {
    expect(judgeLegArtifact(GENUINE_WITH_SALUTATION, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('CL-a the re-run 28 CMO claim-only leg over its generic messaging file is not usable', () => {
    expect(isUsableSubResult(CMO_LEG_R28, { taskText: TASK })).toBe(false);
  });

  test('CL-b the CMO claim-only leg assembles as an unusable gap and its claim text is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_LEG_R28],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    const gap = pkg.gaps.find((g) => g.agentId === 'cmo');
    expect(gap).toBeTruthy();
    expect(gap.reason).toBe('unusable');
    expect(pkg.complete).toBe(false);
    expect(pkg.text).not.toContain('has been drafted and saved');
  });

  test('CL-c a claim-only leg with a receipt but no judged artifact content is not usable', () => {
    expect(isUsableSubResult(CMO_CLAIM_NO_CONTENT, { taskText: TASK })).toBe(false);
  });

  test('CL-d a claim-only leg with no judged content is unusable with no task text supplied', () => {
    expect(isUsableSubResult(CMO_CLAIM_NO_CONTENT)).toBe(false);
  });

  test('CL-e a claim-only leg text over a genuine deliverable is usable and included', () => {
    expect(isUsableSubResult(CLAIM_OVER_GENUINE, { taskText: TASK })).toBe(true);
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CLAIM_OVER_GENUINE],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).toContain('cco');
  });
});
