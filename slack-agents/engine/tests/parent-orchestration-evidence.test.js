'use strict';
// US-176 / US-FW-096 — a coordinating parent's generation and checkpoint
// must count the sub-work it executed before generating. RED until
// utils/orchestrationEvidence.js lands, decideTextOnlyAnswer accepts
// orchestrationWorkCount, and hasCheckpointEvidence honors a recorded
// orchestrationEvidenceCount.
const { countSubResultEvidence, hasSubResultEvidence } = require('../../utils/orchestrationEvidence');
const { decideTextOnlyAnswer } = require('../../utils/memoryAnswerGate');
const { hasCheckpointEvidence, assessTerminalOutcome } = require('../../utils/checkpointResumeGuard');

// The re-run 17 shapes, read from the staging checkpoint store on
// 2026-12-09: the cmo sub-run banked a fileWrite, the cco sub-run a
// vikunjaComment; the parent banked one failed webFetch of its own.
const cmoSub = {
  agentId: 'cmo',
  result: {
    completed: true,
    response: '[from: CMO → Exec PM] Positioning drafted.',
    toolResults: [{ tool: 'fileWrite', args: { path: 'positioning.md' }, result: { ok: true } }],
  },
};
const ccoSub = {
  agentId: 'cco',
  result: {
    completed: true,
    response: '[from: CCO → Exec PM] Draft written.',
    toolResults: [{ tool: 'vikunjaComment', result: { ok: true } }],
  },
};
const failedSub = {
  agentId: 'cro',
  result: {
    completed: false,
    response: '',
    toolResults: [{ tool: 'webFetch', result: { ok: false } }],
  },
};
const proseSub = {
  agentId: 'cro',
  result: { completed: true, response: '[from: CRO → Exec PM] Here is my summary.', toolResults: [] },
};

const rerun17ParentCheckpoint = {
  status: 'done',
  response: 'Milestones: positioning and draft steps are under way.',
  messages: [
    { role: 'user', content: 'Take the launch one-pager from idea to reviewed draft by Friday.' },
    { role: 'assistant', content: 'Milestones: positioning and draft steps are under way.' },
  ],
  toolResults: [{ tool: 'webFetch', args: { url: 'https://spokbot.org' }, result: { ok: false } }],
};

describe('US-176 orchestration evidence counting', () => {
  test('PO-a completed subs successful tool work counts (the re-run 17 sub shape)', () => {
    expect(countSubResultEvidence([cmoSub, ccoSub])).toBe(2);
    expect(hasSubResultEvidence([cmoSub, ccoSub])).toBe(true);
  });

  test('PO-b failed, incomplete, and prose-only subs count zero', () => {
    expect(countSubResultEvidence([failedSub, proseSub])).toBe(0);
    expect(hasSubResultEvidence([failedSub, proseSub])).toBe(false);
    expect(countSubResultEvidence([])).toBe(0);
    expect(countSubResultEvidence(null)).toBe(0);
    expect(countSubResultEvidence('nope')).toBe(0);
  });

  test('PO-c engine receipt shape (status ok) on a completed sub counts', () => {
    const receiptSub = {
      agentId: 'cco',
      result: { completed: true, response: 'Posted.', receipts: [{ tool: 'slackPost', status: 'ok' }, { tool: 'webFetch', status: 'error' }] },
    };
    expect(countSubResultEvidence([receiptSub])).toBe(1);
  });
});

describe('US-176 gate decision with orchestration work', () => {
  const base = { isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 1, hasOutputSchema: false, text: 'Package assembled from the team results.', evidenceRequired: true };

  test('PO-d an orchestrating parent text-only answer is allowed as orchestration_work', () => {
    expect(decideTextOnlyAnswer({ ...base, orchestrationWorkCount: 2 })).toEqual({ allow: true, reason: 'orchestration_work' });
  });

  test('PO-e zero or missing orchestration work keeps the US-168 evidence_required rejection', () => {
    expect(decideTextOnlyAnswer({ ...base, orchestrationWorkCount: 0 })).toEqual({ allow: false, reason: 'evidence_required' });
    expect(decideTextOnlyAnswer({ ...base })).toEqual({ allow: false, reason: 'evidence_required' });
    expect(decideTextOnlyAnswer({ ...base, orchestrationWorkCount: 'two' })).toEqual({ allow: false, reason: 'evidence_required' });
  });

  test('PO-f empty and schema decisions still win over orchestration evidence', () => {
    expect(decideTextOnlyAnswer({ ...base, text: '   ', orchestrationWorkCount: 2 })).toEqual({ allow: false, reason: 'empty' });
    expect(decideTextOnlyAnswer({ ...base, hasOutputSchema: true, orchestrationWorkCount: 2 })).toEqual({ allow: false, reason: 'schema' });
  });
});

describe('US-176 terminal checkpoint assessment with orchestration evidence', () => {
  test('PO-g the re-run 17 parent shape with a recorded count is evidence-backed', () => {
    const cp = { ...rerun17ParentCheckpoint, orchestrationEvidenceCount: 2 };
    expect(hasCheckpointEvidence(cp)).toBe(true);
    expect(assessTerminalOutcome(cp)).toBe('evidence-backed');
  });

  test('PO-h no recorded count keeps the US-167 evidence-free assessment', () => {
    expect(hasCheckpointEvidence(rerun17ParentCheckpoint)).toBe(false);
    expect(assessTerminalOutcome(rerun17ParentCheckpoint)).toBe('evidence-free');
    const zero = { ...rerun17ParentCheckpoint, orchestrationEvidenceCount: 0 };
    expect(assessTerminalOutcome(zero)).toBe('evidence-free');
  });
});

describe('US-176 no mutation', () => {
  test('PO-i counting and assessing never mutate the caller objects', () => {
    const subs = JSON.parse(JSON.stringify([cmoSub, failedSub]));
    const cp = { ...JSON.parse(JSON.stringify(rerun17ParentCheckpoint)), orchestrationEvidenceCount: 1 };
    const subsBefore = JSON.stringify(subs);
    const cpBefore = JSON.stringify(cp);
    countSubResultEvidence(subs);
    hasCheckpointEvidence(cp);
    assessTerminalOutcome(cp);
    expect(JSON.stringify(subs)).toBe(subsBefore);
    expect(JSON.stringify(cp)).toBe(cpBefore);
  });
});
