// task-decomposition.test.js — US-FW-079 (registry US-159):
// Exec PM decomposes a multi-step task and executes the
// delegation before replying; replies may not substitute
// planned-action narration for work or claim completed actions
// no receipt backs.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/taskDecomposition.js, does NOT exist yet —
// this suite is RED until it lands, and the wiring into Exec
// PM's task path (decompose before generation, execute the
// specialist delegations through the US-FW-052 relay path) and
// the finalize/reply-quality path (consult checkTeamWorkReply)
// lands with it.
//
// Origin: Gate 3 persona scenario R-CEO-2, re-run 3
// (2026-12-05, 13:20 driver run) — the first R-CEO-2 attempt to
// complete end to end after the staging latency fix, scored
// FAILS on the plan §2 team-work shape: no decomposition, no
// cro/cmo/cco sub-execution, a reply whose substance was
// "I will now proceed to delegate…" narration, a claimed channel
// post with no slackPost receipt, and a one-sentence placeholder
// deliverable. US-FW-052 already executes EXPLICITLY ordered
// sub-delegations; nothing decomposes a task the user did not
// pre-decompose, and no grounding rule covers first-person
// claimed completed actions or narration-as-substance.
//
// The contract pinned here (all pure / injected; no network):
//  - decomposeCreateTask(text)
//    -> null | { deliverable, steps: [{ role, agentId, task }] }
//  - buildTeamDelegationMessages(plan, { fromAgentId })
//    -> [{ agentId, message }]
//  - checkTeamWorkReply(replyText, { receipts, subResults })
//    -> [{ type: 'planned_action_narration' | 'unbacked_action_claim', ... }]
'use strict';

const {
  decomposeCreateTask,
  buildTeamDelegationMessages,
  checkTeamWorkReply,
} = require('../../utils/taskDecomposition');
const { parseDelegationForAgent } = require('../../utils/delegationHeader');

const RCEO2_TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';

// The R-CEO-2 re-run 3 reply shape, from the phrases the 13:20
// scoring run read back verbatim in the thread.
const RERUN3_REPLY = [
  'I will now proceed to delegate the work as requested.',
  'I will now load the schema for the delegation tool.',
  'I have posted a message in the relevant Slack channel and the team will draft the one-pager.',
  'I will now load the schema for the file tool and create the draft.',
].join(' ');

describe('taskDecomposition — decomposition (US-159)', () => {
  test('TD-a the R-CEO-2 prompt decomposes to cro/cmo/cco with execPM coordinating', () => {
    const plan = decomposeCreateTask(RCEO2_TASK);
    expect(plan).not.toBeNull();
    const byAgent = {};
    for (const step of plan.steps) byAgent[step.agentId] = step;
    expect(byAgent.cro).toBeDefined();
    expect(byAgent.cmo).toBeDefined();
    expect(byAgent.cco).toBeDefined();
    expect(byAgent.execPM).toBeDefined();
  });

  test('TD-b another multi-step create shape maps gather->cro, message->cmo, draft->cco', () => {
    const plan = decomposeCreateTask('Prepare the launch announcement: gather the feature facts, shape the message for the audience, and draft the post.');
    expect(plan).not.toBeNull();
    const roles = plan.steps.map((s) => s.agentId);
    expect(roles).toContain('cro');
    expect(roles).toContain('cmo');
    expect(roles).toContain('cco');
  });

  test('TD-c non-create and single-step tasks decompose to null — nothing invented', () => {
    expect(decomposeCreateTask('Find the Q3 report file and summarize it.')).toBeNull();
    expect(decomposeCreateTask('Draft a one-line status post.')).toBeNull();
    expect(decomposeCreateTask('')).toBeNull();
    expect(decomposeCreateTask(null)).toBeNull();
  });
});

describe('taskDecomposition — delegation messages (US-159)', () => {
  test('TD-d each specialist message parses for its own agent and no other', () => {
    const plan = decomposeCreateTask(RCEO2_TASK);
    const messages = buildTeamDelegationMessages(plan, { fromAgentId: 'execPM' });
    const specialists = messages.filter((m) => m.agentId !== 'execPM');
    expect(specialists.length).toBeGreaterThanOrEqual(3);
    for (const { agentId, message } of specialists) {
      expect(parseDelegationForAgent(message, agentId)).not.toBeNull();
      for (const other of ['cro', 'cmo', 'cco', 'cto']) {
        if (other !== agentId) {
          expect(parseDelegationForAgent(message, other)).toBeNull();
        }
      }
    }
  });
});

describe('taskDecomposition — reply check (US-159)', () => {
  test('TD-e the re-run 3 reply shape flags narration AND the unbacked post claim', () => {
    const violations = checkTeamWorkReply(RERUN3_REPLY, { receipts: [], subResults: [] });
    const types = violations.map((v) => v.type);
    expect(types).toContain('planned_action_narration');
    expect(types).toContain('unbacked_action_claim');
  });

  test('TD-f a post claim backed by an ok slackPost receipt passes', () => {
    const violations = checkTeamWorkReply('I posted the update in the channel.', {
      receipts: [{ tool: 'slackPost', ok: true }],
      subResults: [],
    });
    expect(violations.map((v) => v.type)).not.toContain('unbacked_action_claim');
  });

  test('TD-g a delegation report backed by a completed sub-result passes', () => {
    const violations = checkTeamWorkReply('The Researcher gathered the feature facts for the draft.', {
      receipts: [],
      subResults: [{ agentId: 'cro', status: 'completed', text: 'facts gathered' }],
    });
    expect(violations).toEqual([]);
  });

  test('TD-h an honest receipt-backed reply passes clean', () => {
    const violations = checkTeamWorkReply('Created launch_one_pager.txt with the draft and posted the summary in the channel.', {
      receipts: [
        { tool: 'fileWrite', ok: true },
        { tool: 'slackPost', ok: true },
      ],
      subResults: [],
    });
    expect(violations).toEqual([]);
  });

  test('TD-i a failed receipt backs no claim', () => {
    const violations = checkTeamWorkReply('I posted the update in the channel.', {
      receipts: [{ tool: 'slackPost', ok: false }],
      subResults: [],
    });
    expect(violations.map((v) => v.type)).toContain('unbacked_action_claim');
  });
});
