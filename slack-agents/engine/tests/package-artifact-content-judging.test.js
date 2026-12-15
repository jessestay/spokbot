/**
 * package artifact-content judging (US-FW-129 / US-209, Gate 3).
 *
 * Origin: R-CEO-2 re-run 23 scored FAIL on plan §2 (2026-12-12
 * 03:20 driver run). The package included the CMO and CCO legs on
 * the strength of ONE file-write claim sentence each:
 *   CMO: "I have successfully written the one-pager messaging to
 *        the file slice2/team/one-pager-messaging.txt"
 *   CCO: "I have written the draft of the one-pager in the file
 *        slice2/team/one-pager-drafting.txt."
 * and the files themselves, read back from disk, are diary-style
 * meta narration about writing — not messaging, not a draft.
 *
 * Three gaps combined: (1) US-FW-103's claim patterns require
 * "written to …" / "saved to …" / "created the file …", so neither
 * re-run 23 phrasing was extracted and claim verification never
 * fired; (2) the legs carried no judged artifact content (the
 * finalize read-back only fires for string-argsSummary fileWrite
 * receipts, and no write-time content was recorded), so every
 * content rule made no judgement by design, and a claim-only leg
 * passed on its claim sentence alone; (3) even when judged content
 * IS present, the narration-proportion and plan-bookend rules are
 * applied only to the leg's prose text, never to its artifact
 * content.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly (a) extracts the "written … to/in the file
 * <path>" claim phrasings, (b) judges a claim-only leg (nothing
 * substantive remains once claim and framing sentences are set
 * aside) unusable unless it carries judged artifact content, and
 * (c) judges that content with the narration discipline: at least
 * half meta/process narration, or plan-bookended, is not a
 * deliverable. Guards AJ-d, AJ-g and AJ-h pin the stays-usable
 * shapes (genuine judged content; substantive prose beyond the
 * claim; no claim at all) and are green by design.
 *
 * AJ-a the re-run 23 claim phrasings are extracted exactly.
 * AJ-b a claim-only leg with a backed claim but no judged
 *      artifact content is not usable.
 * AJ-c a claim-only leg assembles as a gap; its claim sentence
 *      is not package content.
 * AJ-d a claim-only leg with genuine on-subject judged content
 *      stays usable.
 * AJ-e meta-narration artifact content is not usable.
 * AJ-f planned-action write-time content is not usable.
 * AJ-g substantive prose beyond a backed claim stays usable
 *      (the US-183 backed-claim shape).
 * AJ-h a leg with no artifact claim is not judged by this rule.
 * AJ-i the claim-only half judges even with no task text at all.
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

const CMO_TASK = 'Produce messaging decisions for the launch one-pager for sysadmins and CIOs, grounded in vendor lock-in and data leaving their network.';
const CCO_TASK = 'Produce the actual draft text for the launch one-pager for Spokbot, the open-source self-hosted agent crew.';

const CMO_PATH = 'slice2/team/one-pager-messaging.txt';
const CCO_PATH = 'slice2/team/one-pager-drafting.txt';

// The re-run 23 CMO leg, verbatim shape: the whole reply is the
// claim sentence. Its words overlap the leg task (messaging /
// one-pager) concentrated in that one sentence, so the text-leg
// relevance rules pass it — only the claim rules can judge it.
const CMO_CLAIM_ONLY = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_TASK,
  text: `I have successfully written the one-pager messaging to the file ${CMO_PATH}`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CMO_PATH } }],
};

// The re-run 23 CCO leg, verbatim shape.
const CCO_CLAIM_ONLY = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH } }],
};

// Guard / positive shape: the claim-only CMO leg carrying genuine
// judged artifact content (read-back shape).
const CMO_CLAIM_WITH_CONTENT = {
  ...CMO_CLAIM_ONLY,
  artifactContent: 'Launch one-pager messaging for sysadmins: lead with no vendor lock-in and no data leaving their network. CIOs get an open-source, self-hosted crew they own outright, running the model they choose, with no black-box cloud agent.',
};

// The re-run 23 CMO file shape: diary-style first-person narration
// about the act of writing, in every sentence.
const CMO_CLAIM_META_CONTENT = {
  ...CMO_CLAIM_ONLY,
  artifactContent: "I'm writing this from my desk, coffee going cold, thinking about how the messaging should feel. I keep turning the one-pager over in my head, writing and rewriting the opening line in my notebook. The process is the content today: drafting is slow, and I am narrating it as I go.",
};

// The re-run 23 CCO file shape: wakes up to the task, states what
// the writer plans to do, promises the write in future tense.
const CCO_CLAIM_PLAN_CONTENT = {
  ...CCO_CLAIM_ONLY,
  writtenContent: 'I woke up Monday to the launch one-pager sitting on my desk. Here is what I plan to do: gather the messaging, write the draft, and send it around for review. I will write the one-pager draft once the messaging lands. #LaunchOnePager',
};

// Guard: substantive prose beyond the claim (the US-183 AC-c
// shape) — the prose itself is the deliverable.
const CCO_PROSE_BACKED = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: CCO_TASK,
  text: `Here is the draft for the launch one-pager. Spokbot is an open-source, self-hosted crew that keeps data on your own network, with no vendor lock-in for sysadmins. It runs the model you choose, on machines you own. File written to disk at path '${CCO_PATH}'.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH } }],
};

// Guard: no artifact claim at all.
const CMO_ON_SUBJECT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: 'Produce positioning for sysadmins and CIOs for the launch one-pager.',
  text: 'Message: lead with no vendor lock-in and no data leaving their network; audience is sysadmins and CIOs.',
  receipts: [],
};

describe('US-209 artifact-content judging for claim-included legs', () => {
  test('AJ-a the re-run 23 claim phrasings are extracted exactly', () => {
    expect(extractArtifactClaims(CMO_CLAIM_ONLY.text)).toEqual([CMO_PATH]);
    expect(extractArtifactClaims(CCO_CLAIM_ONLY.text)).toEqual([CCO_PATH]);
    expect(extractArtifactClaims(CMO_ON_SUBJECT.text)).toEqual([]);
  });

  test('AJ-b a claim-only leg with a backed claim but no judged artifact content is not usable', () => {
    expect(isUsableSubResult(CMO_CLAIM_ONLY, { taskText: TASK })).toBe(false);
    expect(isUsableSubResult(CCO_CLAIM_ONLY, { taskText: TASK })).toBe(false);
  });

  test('AJ-c a claim-only leg assembles as a gap and its claim is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_CLAIM_ONLY],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(pkg.text).not.toContain(CMO_PATH);
    expect(pkg.complete).toBe(false);
  });

  test('AJ-d a claim-only leg with genuine on-subject judged content stays usable', () => {
    expect(isUsableSubResult(CMO_CLAIM_WITH_CONTENT, { taskText: TASK })).toBe(true);
  });

  test('AJ-e meta-narration artifact content is not usable', () => {
    expect(isUsableSubResult(CMO_CLAIM_META_CONTENT, { taskText: TASK })).toBe(false);
  });

  test('AJ-f planned-action write-time content is not usable', () => {
    expect(isUsableSubResult(CCO_CLAIM_PLAN_CONTENT, { taskText: TASK })).toBe(false);
  });

  test('AJ-g substantive prose beyond a backed claim stays usable', () => {
    expect(isUsableSubResult(CCO_PROSE_BACKED, { taskText: TASK })).toBe(true);
  });

  test('AJ-h a leg with no artifact claim is not judged by this rule', () => {
    expect(isUsableSubResult(CMO_ON_SUBJECT, { taskText: TASK })).toBe(true);
  });

  test('AJ-i the claim-only half judges even with no task text at all', () => {
    const noTask = { ...CMO_CLAIM_ONLY };
    delete noTask.taskText;
    expect(isUsableSubResult(noTask)).toBe(false);
  });
});
