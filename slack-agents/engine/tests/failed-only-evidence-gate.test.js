'use strict';
// US-178 / US-FW-098 — failed-only own tool work must reach the
// evidence gate. RED until utils/anthropic.js keys local-route gate
// entry (and the toolWorkCount it passes) on SUCCESSFUL tool
// executions instead of raw toolResults.length.
//
// Origin: US-177 probe run 2 (2026-12-09, scored 21:20). The CMO
// sub-leg banked the fileWrite and the parent did not re-execute it,
// but the parent's own list held one FAILED vikunjaComment. Because
// generateWithTools consulted decideTextOnlyAnswer only when
// toolResults.length === 0, the gate branch never ran: US-176's
// orchestration evidence was never judged or logged, and US-168 was
// bypassed by a failed attempt.
//
// These tests drive the real generateWithTools with only the model
// layer mocked (the kernel-p1-gate harness), so the caller wiring —
// not just the pure decision layer — is what is pinned.

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'failed-only-gate-'));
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

// MCP discovery is not the subject: keep the static registry so the
// suite is hermetic in staging (no live server discovery).
jest.mock('../../utils/mcpTools', () => ({
  buildMcpToolDefs: jest.fn(async () => ({})),
  mcpBudgetFor: jest.fn(() => 0),
}));

const { generateWithTools } = require('../../utils/anthropic');
const { SANDBOX } = require('../../utils/agentTools');

let logSpy;
let seq = 0;
const written = [];

beforeEach(() => {
  mockChat.mockReset();
  mockChatTurn.mockReset();
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { logSpy.mockRestore(); });
afterAll(() => {
  for (const name of written) {
    try { fs.unlinkSync(path.join(SANDBOX, name)); } catch { /* ignore */ }
  }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
});

function gateLogs() {
  return logSpy.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes('quality gate'));
}

// One scripted generation: the given tool-call turns, then final text.
async function run({ toolTurns, route = 'macf-local', finalText, ...options }) {
  seq++;
  const missing = `us178-missing-${process.pid}-${seq}.txt`;
  let turn = 0;
  mockChatTurn.mockImplementation(async () => {
    turn++;
    if (turn <= toolTurns.length) {
      return { text: '', toolCalls: toolTurns[turn - 1](missing), route };
    }
    return { text: finalText, toolCalls: [], route };
  });
  return generateWithTools({
    systemPrompt: 'You are a test agent.',
    context: `Check ${missing} and report the coordinated result.`,
    maxTokens: 500,
    agentId: 'execPM',
    taskId: 178,
    ...options,
  });
}

const failedRead = (missing) => [{ id: 'f1', toolName: 'fileRead', args: { path: missing } }];

describe('US-178 failed-only tool work reaches the evidence gate', () => {
  test('FG-a failed-only parent with sub-work is allowed AND logged as orchestration_work', async () => {
    const result = await run({
      toolTurns: [failedRead],
      finalText: 'The CMO completed the delegated file step; package assembled from the team results.',
      evidenceRequired: true,
      orchestrationEvidenceCount: 2,
      memoryRecordCount: 1,
    });
    expect(result.toolResults).toHaveLength(1);
    expect(result.toolResults[0].result.ok).toBe(false);
    expect(result.response).toMatch(/CMO completed/);
    expect(gateLogs().join('\n')).toMatch(/allowed as orchestration_work/);
  });

  test('FG-b failed-only evidence-required run with no sub-work fails as no_result', async () => {
    const result = await run({
      toolTurns: [failedRead],
      finalText: 'The work appears to be complete and ready.',
      evidenceRequired: true,
      orchestrationEvidenceCount: 0,
      memoryRecordCount: 1,
    });
    expect(result.toolResults[0].result.ok).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.errorClass).toBe('no_result');
    expect(result.response).toBeNull();
  });

  test('FG-c one failure plus one success still completes on own tool work', async () => {
    const name = `us178-ok-${process.pid}-${Date.now()}.txt`;
    written.push(name);
    const result = await run({
      toolTurns: [
        failedRead,
        () => [{ id: 's1', toolName: 'fileWrite', args: { path: name, content: 'banked' } }],
      ],
      finalText: 'Wrote the result file after the missing input.',
      evidenceRequired: true,
      orchestrationEvidenceCount: 0,
    });
    expect(result.toolResults.map((t) => t.result.ok)).toEqual([false, true]);
    expect(result.response).toMatch(/Wrote the result/);
    expect(fs.readFileSync(path.join(SANDBOX, name), 'utf8')).toBe('banked');
  });

  test('FG-d failed-only non-action run keeps the US-136 memory_answer allowance, logged', async () => {
    const result = await run({
      toolTurns: [failedRead],
      finalText: "The user's favorite status color is teal.",
      evidenceRequired: false,
      orchestrationEvidenceCount: 0,
      memoryRecordCount: 1,
    });
    expect(result.response).toMatch(/teal/);
    expect(gateLogs().join('\n')).toMatch(/allowed as memory_answer/);
  });

  test('FG-e failed-only local run with nothing behind it fails as no_result', async () => {
    const result = await run({
      toolTurns: [failedRead],
      finalText: 'Here is my summary, trust me.',
      evidenceRequired: false,
      orchestrationEvidenceCount: 0,
      memoryRecordCount: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.errorClass).toBe('no_result');
    expect(result.response).toBeNull();
  });

  test('FG-f cloud-route failed-only completion is unchanged', async () => {
    const result = await run({
      toolTurns: [failedRead],
      route: 'macf-smart-paid',
      finalText: 'A perfectly good text answer.',
      evidenceRequired: true,
      orchestrationEvidenceCount: 0,
    });
    expect(result.response).toMatch(/perfectly good/);
    expect(result.localRoute).toBeFalsy();
  });
});
