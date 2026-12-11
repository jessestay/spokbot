// tool-budget.test.js — Phase 1 slice 3 (US-FW-038): payload
// discipline for generateWithTools.
//
// Slice 2 measured the live directive payload at 8,194 tokens
// (Ollama journal) against budgets derived from slice 1's
// ~4,500-token fixture, which held the native registry only.
// The delta is the MCP tool definitions merged per run: they
// carried a call-count budget but no token budget, so a CTO turn
// shipped the full JSON schemas of every discovered tool on ~18
// granted servers, and one turn needed 780–1,390s at the box's
// contended prompt-eval rate — dead at the 900s leg budget.
//
// The shaping contract pinned here (utils/toolBudget.js, wired
// into utils/anthropic.js):
//  - When the assembled payload (system + user + full tool defs)
//    fits the budget, attachment is UNCHANGED (full mode).
//  - When it does not, the turn attaches a small core in full
//    (file/web execution essentials) plus the loadToolSchema
//    meta-tool, and every other tool is listed in a compact
//    index appended to the system prompt. The index degrades
//    (full line -> short line -> name only) until it fits.
//  - NO capability is deleted: dispatch (runTool) always uses
//    the full registry, so a deferred tool executes whether the
//    model loads its schema first or calls it directly from the
//    index line. loadToolSchema is harness plumbing: it does
//    not count as executed tool work for the #807 quality gate.
//
// Harness mirrors anthropic-local-smart-gate.test.js (litellm
// mocked, real executeTool against a tmp state dir).

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-budget-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
process.env.MACF_TOOL_AUDIT_GAP_FILE = path.join(TMP, 'gaps.json');
delete process.env.ANTHROPIC_API_KEY;

const mockChat = jest.fn();
const mockChatTurn = jest.fn();
jest.mock('../../utils/litellm', () => ({
  isConfigured: () => true,
  chat: (...args) => mockChat(...args),
  chatTurn: (...args) => mockChatTurn(...args),
}));

const toolBudget = require('../../utils/toolBudget');
const { generateWithTools, openAiToolDefs } = require('../../utils/anthropic');
const { TOOLS } = require('../../utils/agentTools');
const { EXECUTION_REQUIREMENT } = require('../../utils/agentBase');
const config = require('../../config');

const serializeDefs = (subset) => JSON.stringify(openAiToolDefs(subset));

// A synthetic MCP registry entry shaped like the real ones
// buildMcpToolDefs produces (description + server JSON Schema +
// strict:false + mcp routing), padded so its serialized OpenAI
// def is ~targetChars — the size class slice 3 measured live.
function fakeMcpEntry(server, tool, targetChars) {
  const entry = {
    description: `[MCP:${server}] Perform the ${tool} operation on the ${server} service, with full validation of inputs and a structured result.`,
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
    mcp: { server, tool },
  };
  const size = () => JSON.stringify(openAiToolDefs({ [`mcp_${server}_${tool}`]: entry })).length;
  let pad = 0;
  while (size() < targetChars) {
    pad += 8;
    entry.argsSchema.properties.options.description = 'Operation-specific options, serialized as text. ' + 'x'.repeat(pad);
  }
  return entry;
}

function fakeMcpToolbox(toolCount, charsEach) {
  const servers = ['alpha', 'bravo', 'charlie', 'delta'];
  const out = {};
  for (let i = 0; i < toolCount; i++) {
    const server = servers[i % servers.length];
    const tool = `op_${i}`;
    out[`mcp_${server}_${tool}`] = fakeMcpEntry(server, tool, charsEach);
  }
  return out;
}

// The CTO-shaped payload: real CTO system prompt (with the
// harness's EXECUTION_REQUIREMENT append), a directive-shaped
// user wrapper, the real native registry, and an MCP set sized
// to the live measurement (~14,250 serialized def chars).
const CTO_SYSTEM = `${config.AGENTS.cto.systemPrompt}\n\n${EXECUTION_REQUIREMENT}`;
const DIRECTIVE_USER = 'Task: Technical request from CEO: "write a one-line memo file, then report what you did"\n\nYou have tools available on the native tool channel. Call them when the task needs real output (files, verified links). When the work is done, write your final answer directly in plain prose — never write tool calls or tool results as text. Be concise. No thinking-process narration.';

beforeEach(() => { mockChat.mockReset(); mockChatTurn.mockReset(); });
afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

describe('estimateTokens — the budget estimator', () => {
  test('ceil(chars/4), empty is 0', () => {
    expect(toolBudget.estimateTokens('')).toBe(0);
    expect(toolBudget.estimateTokens('abcd')).toBe(1);
    expect(toolBudget.estimateTokens('abcde')).toBe(2);
  });

  test('reads the slice-1 fixture payload within calibration of the Ollama-measured 4,744', () => {
    const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'tests', 'fixtures', 'directive-payload.json'), 'utf8'));
    const est = toolBudget.estimateTokens(fixture.system)
      + toolBudget.estimateTokens(fixture.user)
      + toolBudget.estimateTokens(JSON.stringify(fixture.tools));
    // Conservative by design (chars/4 vs the fixture's measured
    // ~4.32 chars/token): must land in a +0%/+15% band, never under.
    expect(est).toBeGreaterThanOrEqual(4744);
    expect(est).toBeLessThanOrEqual(5450);
  });
});

describe('createToolShaping — mode selection and the budget', () => {
  test('small payload -> null (full attachment, no behavior change)', () => {
    const shaping = toolBudget.createToolShaping(
      { fileRead: TOOLS.fileRead },
      { budgetTokens: 5000, systemText: 'You are a test agent.', userText: 'Task: read a file', serializeDefs },
    );
    expect(shaping).toBeNull();
  });

  test('CTO-shaped payload -> shaped, estimate <= 5,000, nothing dropped', () => {
    const toolbox = { ...TOOLS, ...fakeMcpToolbox(30, 475) };
    const fullEstimate = toolBudget.estimateTokens(CTO_SYSTEM) + toolBudget.estimateTokens(DIRECTIVE_USER)
      + toolBudget.estimateTokens(serializeDefs(toolbox));
    expect(fullEstimate).toBeGreaterThan(8000); // live-sized, like the measured 8,194-token turn

    const shaping = toolBudget.createToolShaping(toolbox, {
      budgetTokens: 5000, systemText: CTO_SYSTEM, userText: DIRECTIVE_USER, serializeDefs,
    });
    expect(shaping).not.toBeNull();
    expect(shaping.mode).toBe('shaped');
    expect(shaping.estimate).toBeLessThanOrEqual(5000);

    // Core + meta attached in full; deferred tools NOT attached.
    const attached = shaping.attachedToolbox(new Set());
    for (const core of toolBudget.CORE_TOOLS) expect(attached[core]).toBeDefined();
    expect(attached[toolBudget.LOAD_TOOL_NAME]).toBeDefined();
    expect(attached.codeRead).toBeUndefined();
    expect(attached.mcp_alpha_op_0).toBeUndefined();

    // Every toolbox tool is still named: attached or in the index.
    const named = new Set([...Object.keys(attached), ...shaping.deferredNames]);
    for (const name of Object.keys(toolbox)) {
      expect(named.has(name)).toBe(true);
      if (!attached[name]) expect(shaping.indexText).toContain(name);
    }
    expect(shaping.indexText).toContain(toolBudget.LOAD_TOOL_NAME);
  });

  test('expansion: a loaded tool joins the attached set with its real registry entry', () => {
    const toolbox = { ...TOOLS, ...fakeMcpToolbox(30, 475) };
    const shaping = toolBudget.createToolShaping(toolbox, {
      budgetTokens: 5000, systemText: CTO_SYSTEM, userText: DIRECTIVE_USER, serializeDefs,
    });
    const attached = shaping.attachedToolbox(new Set(['codeRead', 'mcp_alpha_op_0']));
    expect(attached.codeRead).toBe(toolbox.codeRead);
    expect(attached.mcp_alpha_op_0).toBe(toolbox.mcp_alpha_op_0);
  });

  test('250-tool toolbox still fits: index degrades, no name dropped', () => {
    const toolbox = { ...TOOLS, ...fakeMcpToolbox(250, 475) };
    const shaping = toolBudget.createToolShaping(toolbox, {
      budgetTokens: 5000, systemText: CTO_SYSTEM, userText: DIRECTIVE_USER, serializeDefs,
    });
    expect(shaping).not.toBeNull();
    expect(shaping.estimate).toBeLessThanOrEqual(5000);
    // Even name-only lines overflow at this scale: the index is
    // truncated with an honest trailer, and the unlisted tail
    // stays reachable through loadToolSchema search (which scans
    // the full registry) — the budget holds AND nothing is deleted.
    expect(shaping.indexLevel).toBe(4);
    expect(shaping.indexText).toMatch(/more granted tools are not listed/);
    const res = toolBudget.resolveLoad(toolbox, { search: 'op_249' });
    expect(res.result.ok).toBe(true);
    expect(res.result.matches.map(m => m.name)).toContain('mcp_bravo_op_249');
  });
});

describe('schema lookup — the expansion path', () => {
  const toolbox = { ...TOOLS, ...fakeMcpToolbox(6, 475) };

  test('exact name returns the full schema for a deferred tool', () => {
    const res = toolBudget.resolveLoad(toolbox, { name: 'mcp_alpha_op_0' });
    expect(res.expandedName).toBe('mcp_alpha_op_0');
    expect(res.result.ok).toBe(true);
    expect(res.result.schema.description).toContain('[MCP:alpha]');
    expect(res.result.schema.argsSchema.properties.target).toBeDefined();
  });

  test('search finds tools by keyword when the model does not know the name', () => {
    const res = toolBudget.resolveLoad(toolbox, { search: 'bravo' });
    expect(res.result.ok).toBe(true);
    expect(res.result.matches.map(m => m.name)).toContain('mcp_bravo_op_1');
  });

  test('unknown name is a correctable error, not a crash', () => {
    const res = toolBudget.resolveLoad(toolbox, { name: 'nope_not_a_tool' });
    expect(res.expandedName).toBeNull();
    expect(res.result.ok).toBe(false);
  });
});

describe('generateWithTools — shaped mode end to end (mocked transport)', () => {
  beforeEach(() => { process.env.MACF_TOOL_PAYLOAD_BUDGET = '4200'; });
  afterEach(() => { delete process.env.MACF_TOOL_PAYLOAD_BUDGET; });

  test('model loads a deferred schema, next turn carries the full def, tool really executes', async () => {
    const seenTools = [];
    let turn = 0;
    mockChatTurn.mockImplementation(async ({ tools }) => {
      turn++;
      seenTools.push((tools || []).map(t => t.function.name));
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 's1', toolName: 'loadToolSchema', args: { name: 'codeRead' } }], route: 'macf-local-smart' };
      }
      if (turn === 2) {
        return { text: '', toolCalls: [{ id: 's2', toolName: 'codeRead', args: { path: 'slack-agents/package.json' } }], route: 'macf-local-smart' };
      }
      return { text: 'Read the package file as requested.', toolCalls: [], route: 'macf-local-smart' };
    });
    const result = await generateWithTools({
      systemPrompt: config.AGENTS.cto.systemPrompt,
      context: 'Read the slack-agents package file and confirm.',
      maxTokens: 500, agentId: 'cto', taskId: 2201,
    });
    expect(result.response).toContain('Read the package file');
    // Turn 1: shaped — core + meta attached, codeRead deferred.
    expect(seenTools[0]).toContain('loadToolSchema');
    expect(seenTools[0]).toContain('fileWrite');
    expect(seenTools[0]).not.toContain('codeRead');
    // Turn 2: the loaded tool's full def is now attached.
    expect(seenTools[1]).toContain('codeRead');
    // The deferred tool really executed through the real registry.
    const codeReadRun = result.toolResults.find(t => t.tool === 'codeRead');
    expect(codeReadRun).toBeDefined();
    expect(codeReadRun.result.ok).toBe(true);
  }, 120000);

  test('a deferred tool called directly (no schema load) still executes — dispatch is never gated by attachment', async () => {
    let turn = 0;
    mockChatTurn.mockImplementation(async () => {
      turn++;
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 'd1', toolName: 'codeRead', args: { path: 'slack-agents/package.json' } }], route: 'macf-local-smart' };
      }
      return { text: 'Done — read it directly.', toolCalls: [], route: 'macf-local-smart' };
    });
    const result = await generateWithTools({
      systemPrompt: config.AGENTS.cto.systemPrompt,
      context: 'Read the slack-agents package file and confirm.',
      maxTokens: 500, agentId: 'cto', taskId: 2202,
    });
    expect(result.response).toContain('Done');
    const codeReadRun = result.toolResults.find(t => t.tool === 'codeRead');
    expect(codeReadRun).toBeDefined();
    expect(codeReadRun.result.ok).toBe(true);
  }, 120000);

  test('loadToolSchema alone is not tool work: a load-then-text-only run still hits the #807 no_result gate', async () => {
    let turn = 0;
    mockChatTurn.mockImplementation(async () => {
      turn++;
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 'g1', toolName: 'loadToolSchema', args: { name: 'codeRead' } }], route: 'macf-local-smart' };
      }
      return { text: 'Here is my summary, trust me.', toolCalls: [], route: 'macf-local-smart' };
    });
    const result = await generateWithTools({
      systemPrompt: config.AGENTS.cto.systemPrompt,
      context: 'Read the slack-agents package file and summarize it.',
      maxTokens: 500, agentId: 'cto', taskId: 2203,
    });
    expect(result.ok).toBe(false);
    expect(result.errorClass).toBe('no_result');
  }, 120000);
});
