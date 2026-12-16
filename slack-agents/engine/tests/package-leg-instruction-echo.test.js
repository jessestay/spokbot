/**
 * package leg instruction echo (US-FW-159, Gate 3).
 *
 * Origin: R-CEO-2 re-run 35 scored FAIL on plan §2 (2026-12-15
 * driver run). US-FW-158's leg judge was live, but none of its
 * three shapes occurred. The CCO leg's second attempt wrote
 * slice2/team/one-pager-drafting.txt (119 bytes, read back) whose
 * ENTIRE content is the leg's own instruction text copied back:
 * the original directive sentence followed by the leg's step
 * sentence — "Take the launch one-pager from idea to reviewed
 * draft by Friday. Produce the actual draft text, not a plan to
 * draft it." CCO's reply narrated completion, and US-162 assembly
 * INCLUDED the leg as the delivered draft on its fileWrite
 * receipt. The fileWrite receipt verifies a file exists; nothing
 * verified it contains a draft.
 *
 * Why every current rule misses it: the echo carries the task's
 * own subject terms (it IS the task text), so subject-overlap
 * passes it; it is not narration, not a framing/cover sentence,
 * not a research leg, and makes no fetch claim. The one prior
 * echo rule (isEchoWrite, US-FW-089/090/104) judges at assembly
 * only, on WHOLE-content normalized containment — and this
 * artifact concatenates two instruction sentences drawn from
 * different parts of the contract-built leg task (the directive
 * quoted mid-task, the step sentence after it), so the artifact
 * string is never a contiguous substring of either candidate
 * text and the rule cannot fire.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until:
 *  - teamPackageAssembly judges the echo sentence-by-sentence at
 *    leg completion with the reason instruction_echo, and
 *    assembly usability rejects the same shape;
 *  - utils/delegation.js relay() strikes an instruction echo and
 *    re-prompts the leg once (the US-FW-158 fabrication pattern),
 *    failing the leg honestly on a second echo.
 *
 * IE-a the exact re-run 35 artifact judged instruction_echo at
 *      leg completion; applyLegJudgement records the reason;
 *      assembly usability rejects it.
 * IE-b relay strikes the echo, re-prompts once naming it, and a
 *      genuine second answer completes.
 * IE-c a second echo fails the leg with the reason recorded.
 * IE-d guards: a genuine draft quoting an instruction line
 *      verbatim passes judging, assembly, and the relay; a
 *      partial echo (echoed opener, substantive remainder) is
 *      not an echo; no task text means no echo judgement; the
 *      US-FW-158 verdicts keep their own reasons.
 */
'use strict';

const {
  judgeLegArtifact,
  applyLegJudgement,
  judgeLegResult,
  isUsableSubResult,
} = require('../../utils/teamPackageAssembly');
const {
  buildLegTaskText,
} = require('../../utils/decompositionLegContract');
const { decomposeCreateTask } = require('../../utils/taskDecomposition');
const delegation = require('../../utils/delegation');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';
const CCO_PATH = 'slice2/team/one-pager-drafting.txt';
const CRO_PATH = 'slice2/team/one-pager-research.txt';
const CRO_TASK = 'Research Spokbot\'s launch one-pager audience and pain points for sysadmins and CIOs, citing sources you fetch.';

// The re-run 35 drafting file, verbatim (119 bytes, read back
// from the staging sandbox): the directive sentence and the
// leg's own step sentence, concatenated — no draft body.
const ECHO_ARTIFACT = 'Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it.';

function builtLegTask(agentId) {
  const plan = decomposeCreateTask('Take the launch one-pager from idea to reviewed draft by Friday.');
  const step = plan.steps.find((s) => s.agentId === agentId);
  return buildLegTaskText(step, { deliverable: 'one-pager' });
}

// The re-run 35 CCO leg, in the recorded (test-side) shape: the
// contract-built task text, a completion narration that also
// names the written file, and the echo as the fileWrite content.
const CCO_35 = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: builtLegTask('cco'),
  text: `The draft leads with the crew story and closes on the Friday deadline. I have written the draft to the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: ECHO_ARTIFACT } }],
};

// A genuine draft for the same leg: substantive produced content
// in the deliverable's own register.
const GENUINE_DRAFT = 'Your crew, your servers, your call. Spokbot is the open-source, self-hosted agent crew that answers the launch one-pager\'s single point: no vendor lock-in, no data leaving their network, no black-box agent a sysadmin cannot inspect. CIOs get capability without surrendering the boundary; sysadmins get a crew they can audit line by line, running the model they choose. This draft is ready for the Friday review.';

// The leg reply text shared by the genuine shapes: a substantive
// lead sentence plus the file claim (a lone claim sentence would
// route usability through the US-214 claim-only standard, whose
// distinctive-term test is a different contract than this story's).
const LEG_TEXT = `The draft leads with the crew story and closes on the Friday deadline. I have written the draft to the file ${CCO_PATH}.`;

const CCO_GENUINE = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: builtLegTask('cco'),
  text: LEG_TEXT,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: GENUINE_DRAFT } }],
};

// Guard shape: the draft quotes the directive line verbatim (as
// briefs legitimately do) and then delivers a real body.
const CCO_QUOTING = {
  ...CCO_GENUINE,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `"${TASK}" That was the brief. ${GENUINE_DRAFT}` },
  }],
};

// Guard shape: an echoed instruction sentence as the opener,
// substantive produced content after it — a partial echo.
const CCO_PARTIAL_ECHO = {
  ...CCO_GENUINE,
  receipts: [{
    tool: 'fileWrite', status: 'ok',
    argsSummary: { path: CCO_PATH, content: `${TASK} ${GENUINE_DRAFT}` },
  }],
};

// US-FW-158 regression shapes (verdicts must keep their reasons).
const CCO_34_FRAMING = {
  agentId: 'cco', role: 'drafting', status: 'completed',
  taskText: 'Produce the actual draft text for the launch one-pager for Spokbot, the open-source self-hosted agent crew.',
  text: `I have written the draft of the one-pager in the file ${CCO_PATH}.`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: 'Here is the draft text for the one-pager as requested.' } }],
};

const RECALL_FILE = '### Research Brief for One-Pager — Facts Needed: the deadline for the launch one-pager is Friday; the user\'s favorite status color is teal.';
const CRO_34_RECALL = {
  agentId: 'cro', role: 'research', status: 'completed',
  taskText: CRO_TASK,
  text: `I have written the one-pager research to the file ${CRO_PATH}`,
  receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CRO_PATH, content: RECALL_FILE } }],
};

describe('US-FW-159 instruction echo — leg-level judging (IE-a)', () => {
  test('IE-a1 the re-run 35 artifact is judged instruction_echo at leg completion', () => {
    const verdict = judgeLegArtifact(CCO_35, { taskText: TASK });
    expect(verdict.complete).toBe(false);
    expect(verdict.reason).toBe('instruction_echo');
    expect(verdict.snippet).toContain('Take the launch one-pager');
    expect(judgeLegResult(CCO_35, { taskText: TASK }).reason).toBe('instruction_echo');
  });

  test('IE-a2 applyLegJudgement records the reason on the leg', () => {
    const applied = applyLegJudgement(CCO_35, { taskText: TASK });
    expect(applied.status).toBe('failed');
    expect(applied.error).toBe('instruction_echo');
  });

  test('IE-a3 assembly usability rejects the echo leg on the same evidence', () => {
    expect(isUsableSubResult(CCO_35, { taskText: TASK })).toBe(false);
    expect(isUsableSubResult(CCO_GENUINE, { taskText: TASK })).toBe(true);
  });

  test('IE-a4 the echo is the leg task\'s own sentences, not the assembly text alone', () => {
    // Judged with ONLY the leg's built task as corpus (no
    // assembly task text supplied): the step sentence exists
    // nowhere else, and the verdict must still fire.
    expect(judgeLegArtifact(CCO_35, {}).reason).toBe('instruction_echo');
    expect(judgeLegArtifact(CCO_35, { taskText: builtLegTask('cco') }).reason).toBe('instruction_echo');
  });
});

describe('US-FW-159 instruction echo — guards (IE-d)', () => {
  test('IE-d1 a genuine draft quoting an instruction line verbatim passes judging and assembly', () => {
    expect(judgeLegResult(CCO_QUOTING, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
    expect(isUsableSubResult(CCO_QUOTING, { taskText: TASK })).toBe(true);
  });

  test('IE-d2 a partial echo (echoed opener, substantive remainder) is not judged an echo', () => {
    expect(judgeLegResult(CCO_PARTIAL_ECHO, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('IE-d3 a plain genuine draft passes', () => {
    expect(judgeLegResult(CCO_GENUINE, { taskText: TASK }))
      .toEqual({ complete: true, reason: null });
  });

  test('IE-d4 with no task text anywhere, the echo rule makes no judgement', () => {
    const orphan = {
      agentId: 'cco', role: 'drafting', status: 'completed',
      text: `I have written the draft to the file ${CCO_PATH}.`,
      receipts: [{ tool: 'fileWrite', status: 'ok', argsSummary: { path: CCO_PATH, content: ECHO_ARTIFACT } }],
    };
    expect(judgeLegResult(orphan, {})).toEqual({ complete: true, reason: null });
    expect(judgeLegArtifact(orphan, {})).toEqual({ complete: true, reason: null });
  });

  test('IE-d5 the US-FW-158 verdicts keep their own reasons under the widened judge', () => {
    expect(judgeLegArtifact(CCO_34_FRAMING, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'artifact_framing_only' });
    expect(judgeLegArtifact(CRO_34_RECALL, { taskText: TASK }))
      .toEqual({ complete: false, reason: 'recall_only' });
  });
});

describe('US-FW-159 instruction echo — relay wiring (IE-b, IE-c)', () => {
  // Live relay shape: agents return { completed, response,
  // toolResults }. Fake modules record their invocations.
  function fakeAgent(handler) {
    const calls = [];
    return {
      calls,
      handleDelegation: async (message) => {
        calls.push(message);
        return handler(message, calls.length);
      },
    };
  }

  const liveEcho = () => ({
    completed: true, ok: true, agentId: 'cco',
    response: 'I have drafted the one-pager as requested and have produced the actual draft text, not a plan to draft it.',
    toolResults: [{
      tool: 'fileWrite', result: { ok: true },
      argsSummary: { path: CCO_PATH, content: ECHO_ARTIFACT },
    }],
  });

  const liveGenuine = () => ({
    completed: true, ok: true, agentId: 'cco',
    response: `I have written the draft to the file ${CCO_PATH}.`,
    toolResults: [{
      tool: 'fileWrite', result: { ok: true },
      argsSummary: { path: CCO_PATH, content: GENUINE_DRAFT },
    }],
  });

  test('IE-b relay strikes the echo and re-prompts once; a genuine answer completes', async () => {
    const cco = fakeAgent((msg, n) => (n === 1 ? liveEcho() : liveGenuine()));
    delegation.init({ cco }, { cco: 'cco' });
    const subs = await delegation.relay(`[from: Exec PM → CCO] ${builtLegTask('cco')}`, 'execPM');
    expect(cco.calls.length).toBe(2);
    // The re-prompt names the defect: the artifact restated the
    // delegation's own instruction text.
    expect(cco.calls[1]).toMatch(/instruction echo/i);
    expect(cco.calls[1]).toContain('Take the launch one-pager');
    expect(subs.length).toBe(1);
    expect(subs[0].result.completed).toBe(true);
    expect(subs[0].result.response).toBe(liveGenuine().response);
  });

  test('IE-c a second echo fails the leg honestly with the reason recorded', async () => {
    const cco = fakeAgent(() => liveEcho());
    delegation.init({ cco }, { cco: 'cco' });
    const subs = await delegation.relay(`[from: Exec PM → CCO] ${builtLegTask('cco')}`, 'execPM');
    expect(cco.calls.length).toBe(2);
    expect(subs.length).toBe(1);
    expect(subs[0].result.completed).toBe(false);
    expect(subs[0].result.errorClass).toBe('instruction_echo');
    expect(subs[0].result.error).toBe('instruction_echo');
  });

  test('IE-d6 relay passes a genuine draft through untouched (no re-prompt)', async () => {
    const cco = fakeAgent(() => liveGenuine());
    delegation.init({ cco }, { cco: 'cco' });
    const subs = await delegation.relay(`[from: Exec PM → CCO] ${builtLegTask('cco')}`, 'execPM');
    expect(cco.calls.length).toBe(1);
    expect(subs.length).toBe(1);
    expect(subs[0].result.completed).toBe(true);
  });

  test('IE-d7 relay passes a quoting draft through untouched (no re-prompt)', async () => {
    const quoting = () => ({
      completed: true, ok: true, agentId: 'cco',
      response: `I have written the draft to the file ${CCO_PATH}.`,
      toolResults: [{
        tool: 'fileWrite', result: { ok: true },
        argsSummary: { path: CCO_PATH, content: `"${TASK}" That was the brief. ${GENUINE_DRAFT}` },
      }],
    });
    const cco = fakeAgent(() => quoting());
    delegation.init({ cco }, { cco: 'cco' });
    const subs = await delegation.relay(`[from: Exec PM → CCO] ${builtLegTask('cco')}`, 'execPM');
    expect(cco.calls.length).toBe(1);
    expect(subs.length).toBe(1);
    expect(subs[0].result.completed).toBe(true);
  });
});
