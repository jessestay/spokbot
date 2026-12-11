// decomposition-leg-contract.test.js — US-FW-102 (registry US-182):
// decomposition legs carry tool-backed steps, are evidence-classified
// on their own text, and never resume a gate-rejected checkpoint.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/decompositionLegContract.js, does NOT exist yet — this
// suite is RED until it lands, and the wiring (decomposition dispatch
// builds leg texts through the contract; the leg evidence flag is
// computed from the leg text; the retry path consults the resume
// assessment) lands with it.
//
// Origin: Gate 3 persona scenario R-CEO-2, re-run 19 (2026-12-10,
// scored FAIL on plan §2 in the 21:20 driver run) — all three
// specialist legs (cro, cmo, cco) assembled as gaps because every
// leg generation was rejected by the quality gate as no_result.
// Tests-first diagnosis (2026-12-10 23:20 driver run) found:
//  (A) utils/taskDecomposition.js leg tasks ask only for prose and
//      name no tool step or artifact, while the #807/US-168 gate
//      rejects a local text-only answer with zero successful tool
//      work by construction. Core tools ARE attached in full under
//      shaping (utils/toolBudget.js CORE_TOOLS) — shaping is ruled
//      out; the US-180 probe leg, whose task WAS an explicit file
//      step, banked its fileWrite and passed.
//  (B) The evidence-required flag is inherited from the parent
//      directive's text through the run context ("launch" in
//      "Take the launch one-pager…"), and every leg task embeds the
//      same quoted original request — the leg is classified on the
//      parent's words, never its own.
//  (C) Sub-leg checkpoint run IDs are deterministic
//      (${runId}:${agentId}), and the re-run 19 log shows the cmo
//      and cco legs resuming at step 2 on every retry — replaying
//      the conversation that already produced the rejected answer.
//
// The contract pinned here (all pure; no network):
//  - artifactPathForLeg(step, deliverable) -> deterministic per-role path
//  - buildLegTaskText(step, { deliverable }) -> the step's prose ask
//    plus an explicit artifact-writing step naming that path
//  - legHasToolBackedStep(text) -> boolean
//  - classifyLegEvidenceRequired(text) -> boolean, computed on the
//    leg's own text with quoted segments removed
//  - assessLegCheckpointResume(checkpoint)
//    -> 'complete' | 'restart-fresh' | 'resume'
'use strict';

const {
  artifactPathForLeg,
  buildLegTaskText,
  legHasToolBackedStep,
  classifyLegEvidenceRequired,
  assessLegCheckpointResume,
} = require('../../utils/decompositionLegContract');

const { decomposeCreateTask } = require('../../utils/taskDecomposition');

function planSteps() {
  const plan = decomposeCreateTask('Take the launch one-pager from idea to reviewed draft by Friday.');
  if (!plan) throw new Error('fixture plan did not decompose');
  return plan.steps.filter((s) => s.agentId !== 'execPM');
}

describe('US-182 decomposition leg contract', () => {
  test('DL-a: every built leg task names its deterministic artifact file and a write step', () => {
    for (const step of planSteps()) {
      const text = buildLegTaskText(step, { deliverable: 'one-pager' });
      const path = artifactPathForLeg(step, 'one-pager');
      expect(text).toContain(path);
      expect(text).toMatch(/write/i);
      expect(legHasToolBackedStep(text)).toBe(true);
    }
  });

  test('DL-b: a legacy prose-only leg task carries no tool-backed step', () => {
    for (const step of planSteps()) {
      expect(legHasToolBackedStep(step.task)).toBe(false);
    }
    expect(legHasToolBackedStep('Report what you found, plainly and briefly.')).toBe(false);
    expect(legHasToolBackedStep('')).toBe(false);
  });

  test('DL-c: artifact paths are deterministic and distinct per role', () => {
    const [cro, cmo, cco] = planSteps();
    expect(artifactPathForLeg(cro, 'one-pager')).toBe(artifactPathForLeg(cro, 'one-pager'));
    const paths = new Set([cro, cmo, cco].map((s) => artifactPathForLeg(s, 'one-pager')));
    expect(paths.size).toBe(3);
    expect(artifactPathForLeg(cro, 'one-pager')).toMatch(/^slice2\/team\//);
  });

  test('DL-d: the parent\'s quoted wording does not classify the leg', () => {
    for (const step of planSteps()) {
      // Every fixture leg task embeds the quoted original request,
      // whose only action word is "launch".
      expect(step.task).toMatch(/launch/i);
      expect(classifyLegEvidenceRequired(step.task)).toBe(false);
    }
  });

  test('DL-e: the leg\'s own action wording classifies the leg', () => {
    expect(classifyLegEvidenceRequired('Post the announcement to the channel when it is ready.')).toBe(true);
    expect(classifyLegEvidenceRequired('Publish the draft and send it to the reviewers.')).toBe(true);
    expect(classifyLegEvidenceRequired('Gather the facts and report what you found.')).toBe(false);
    expect(classifyLegEvidenceRequired('Shape the message: "the launch plan" is the quoted title only.')).toBe(false);
  });

  test('DL-f: a gate-rejected leg checkpoint (assistant-ending, no successful tool work) restarts fresh', () => {
    const checkpoint = {
      status: 'running',
      messages: [
        { role: 'user', content: 'Gather the facts for the one-pager.' },
        { role: 'assistant', content: 'Here is what I found, in prose.' },
      ],
      toolResults: [],
    };
    expect(assessLegCheckpointResume(checkpoint)).toBe('restart-fresh');
    const failedOnly = {
      status: 'running',
      messages: checkpoint.messages,
      toolResults: [{ tool: 'webFetch', result: { ok: false } }],
    };
    expect(assessLegCheckpointResume(failedOnly)).toBe('restart-fresh');
  });

  test('DL-g: a leg checkpoint with banked tool work resumes; an empty checkpoint resumes', () => {
    const banked = {
      status: 'running',
      messages: [
        { role: 'user', content: 'Gather the facts for the one-pager.' },
        { role: 'assistant', content: null },
        { role: 'tool', content: 'page text' },
      ],
      toolResults: [{ tool: 'webFetch', result: { ok: true } }],
    };
    expect(assessLegCheckpointResume(banked)).toBe('resume');
    expect(assessLegCheckpointResume({ status: 'running', messages: [], toolResults: [] })).toBe('resume');
    expect(assessLegCheckpointResume(null)).toBe('resume');
  });

  test('DL-h: a terminal leg checkpoint is complete and is never mutated by the assessment', () => {
    for (const status of ['done', 'cancelled', 'permanently_dead']) {
      const checkpoint = { status, messages: [{ role: 'assistant', content: 'x' }], toolResults: [] };
      const snapshot = JSON.stringify(checkpoint);
      expect(assessLegCheckpointResume(checkpoint)).toBe('complete');
      expect(JSON.stringify(checkpoint)).toBe(snapshot);
    }
  });
});
