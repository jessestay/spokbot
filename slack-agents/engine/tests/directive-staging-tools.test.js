// directive-staging-tools.test.js — Gate 1 Fix 3 (Spokbot launch
// driver, 2026-11-26): Slack-post + Vikunja tools usable in staging.
//
// Mini-soak evidence (2026-11-21, 4/10), orders #4 and #5:
//  - #4 (CCO, post a note to #content): the CCO tried three
//    workarounds, then replied it has no tool that can post to
//    Slack. Nothing reached the channel.
//  - #5 (ExecPM, comment on a Vikunja task): the agent treated the
//    tracker task as a file in its sandbox and never engaged the
//    tracker tool. The comment was never added.
//
// Root cause confirmed 2026-11-26: the tools EXIST in the registry
// and execute fine in the staging tree (verified live: slackPost
// posted to the staging #content channel; vikunjaComment landed on
// the mini-soak test task). What makes them unusable on a real
// directive run is payload shaping (utils/toolBudget.js,
// US-FW-038): every live directive payload exceeds the 5,000-token
// budget, so shaping engages and only CORE_TOOLS are attached in
// full — file/web tools only. slackPost and the vikunja tools are
// demoted to one-line index entries behind loadToolSchema, a step
// the staging local models demonstrably do not take: the CCO
// concluded it had no posting tool and ExecPM improvised with
// file tools.
//
// Fix pinned here: the directive path's proven landing shapes —
// post the result to a Slack channel, read + comment on the board
// task — join the always-attached core, exactly like the file/web
// shapes slice 3 already core-attached. Role gates at executeTool
// are unchanged (a core-attached schema is not a grant).

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'staging-tools-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_TOOL_AUDIT_GAP_FILE = path.join(TMP, 'gaps.json');
delete process.env.ANTHROPIC_API_KEY;

const toolBudget = require('../../utils/toolBudget');
const { openAiToolDefs } = require('../../utils/anthropic');
const { TOOLS, executeTool } = require('../../utils/agentTools');
const { EXECUTION_REQUIREMENT } = require('../../utils/agentBase');
const config = require('../../config');

const serializeDefs = (subset) => JSON.stringify(openAiToolDefs(subset));

// Live-sized payload: a real agent system prompt + a directive
// wrapper + the full native registry + MCP bulk, mirroring
// tool-budget.test.js's CTO-shaped fixture (measured live at
// 8,194 tokens — shaping always engages at this size).
function fakeMcpEntry(i) {
  return {
    description: `[MCP:stub] Perform operation ${i} on a stub service, with full validation of inputs and a structured result.`,
    argsSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Identifier of the object the operation acts on.' },
        options: { type: 'string', description: 'Operation-specific options, serialized as text.' },
        verbose: { type: 'boolean', description: 'Whether to include extended diagnostics in the result.' },
      },
      required: ['target'],
    },
    strict: false,
    mcp: { server: 'stub', tool: `op_${i}` },
  };
}

const SYSTEM = `${config.AGENTS.cco.systemPrompt}\n\n${EXECUTION_REQUIREMENT}`;
const USER = 'Task: Post a note to the #content channel and comment on the board task when done.\n\nYou have tools available on the native tool channel. Call them when the task needs real output. When the work is done, write your final answer directly in plain prose.';

function shapedToolbox() {
  const toolbox = { ...TOOLS };
  for (let i = 0; i < 30; i++) toolbox[`mcp_stub_op_${i}`] = fakeMcpEntry(i);
  return toolbox;
}

afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

describe('Gate 1 Fix 3 — staging landing tools are first-turn usable on a shaped directive run', () => {
  test('F3-a: the core set includes the two mini-soak landing actuators (slackPost, vikunjaComment)', () => {
    expect(toolBudget.CORE_TOOLS).toContain('slackPost');
    expect(toolBudget.CORE_TOOLS).toContain('vikunjaComment');
  });

  test('F3-b: on an over-budget directive payload, slackPost + vikunja tools are attached in full and the estimate still fits the budget', () => {
    const toolbox = shapedToolbox();
    const shaping = toolBudget.createToolShaping(toolbox, {
      budgetTokens: 5000, systemText: SYSTEM, userText: USER, serializeDefs,
    });
    expect(shaping).not.toBeNull();
    expect(shaping.mode).toBe('shaped');
    const attached = shaping.attachedToolbox(new Set());
    expect(attached.slackPost).toBeDefined();
    expect(attached.slackPost).toBe(toolbox.slackPost);
    expect(attached.vikunjaComment).toBeDefined();
    expect(attached.vikunjaComment).toBe(toolbox.vikunjaComment);
    expect(shaping.deferredNames).not.toContain('slackPost');
    expect(shaping.deferredNames).not.toContain('vikunjaComment');
    expect(shaping.estimate).toBeLessThanOrEqual(5000);
  });

  test('F3-c: shaping still engages and still defers non-core tools (the budget discipline is not defeated)', () => {
    const toolbox = shapedToolbox();
    const shaping = toolBudget.createToolShaping(toolbox, {
      budgetTokens: 5000, systemText: SYSTEM, userText: USER, serializeDefs,
    });
    expect(shaping).not.toBeNull();
    const attached = shaping.attachedToolbox(new Set());
    expect(attached.codeRead).toBeUndefined();
    expect(shaping.deferredNames).toContain('codeRead');
    // Named-or-searchable is the module's own contract: at the
    // deepest index level the name list truncates and the trailer
    // points at loadToolSchema search instead.
    expect(shaping.indexText.includes('codeRead') || shaping.indexText.includes('loadToolSchema')).toBe(true);
  });

  test('F3-d: core attachment is not a grant — executeTool role gates still refuse ungranted agents', () => {
    const post = executeTool('slackPost', { channel: 'C0CK0NSF40P', text: 'hi' }, { agentId: 'cmo', taskId: null });
    expect(post.ok).toBe(false);
    expect(post.errorClass).toBe('permission');
    const comment = executeTool('vikunjaComment', { taskId: 1282, comment: 'hi' }, { agentId: 'unknownagent', taskId: null });
    expect(comment.ok).toBe(false);
    expect(comment.errorClass).toBe('permission');
  });
});
