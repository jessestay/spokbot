'use strict';
// US-180 / US-FW-100 (part 1) — generateWithTools synthesisOnly.
// RED until utils/anthropic.js accepts a synthesisOnly option that
// attaches/executes NO tools. Harness mirrors the US-178 suite:
// the real generateWithTools with only the model layer mocked.

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'synthesis-only-gwt-'));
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
jest.mock('../../utils/mcpTools', () => ({
  buildMcpToolDefs: jest.fn(async () => ({})),
  mcpBudgetFor: jest.fn(() => 0),
}));

const { generateWithTools } = require('../../utils/anthropic');
const { SANDBOX } = require('../../utils/agentTools');

let logSpy;
beforeEach(() => {
  mockChat.mockReset();
  mockChatTurn.mockReset();
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { logSpy.mockRestore(); });
afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

function gateLogs() {
  return logSpy.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes('quality gate'));
}

describe('US-180 generateWithTools synthesisOnly', () => {
  test('SO-a synthesisOnly executes no tool the model attempts and writes no file', async () => {
    const name = `us180-synth-${process.pid}-${Date.now()}.txt`;
    let turn = 0;
    mockChatTurn.mockImplementation(async () => {
      turn++;
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 'w1', toolName: 'fileWrite', args: { path: name, content: 'duplicate' } }], route: 'macf-local' };
      }
      return { text: 'The CMO completed the delegated file step.', toolCalls: [], route: 'macf-local' };
    });
    const result = await generateWithTools({
      systemPrompt: 'You are a test parent.',
      context: 'Confirm the delegated file step completed.',
      maxTokens: 500,
      agentId: 'execPM',
      synthesisOnly: true,
      orchestrationEvidenceCount: 1,
      evidenceRequired: true,
    });
    expect(result.toolResults || []).toHaveLength(0);
    expect(fs.existsSync(path.join(SANDBOX, name))).toBe(false);
    expect(result.response).toMatch(/CMO completed/);
  });

  test('SO-b synthesisOnly text-only completion is allowed and logged as orchestration_work', async () => {
    mockChatTurn.mockImplementation(async () => ({ text: 'Assembled from the team results.', toolCalls: [], route: 'macf-local' }));
    const result = await generateWithTools({
      systemPrompt: 'You are a test parent.',
      context: 'Confirm the delegated step completed.',
      maxTokens: 500,
      agentId: 'execPM',
      synthesisOnly: true,
      orchestrationEvidenceCount: 1,
      evidenceRequired: true,
    });
    expect(result.ok).not.toBe(false);
    expect(result.response).toMatch(/Assembled from the team results/);
    expect(gateLogs().join('\n')).toMatch(/allowed as orchestration_work/);
  });

  test('SO-e without synthesisOnly the same attempted tool call executes (guard)', async () => {
    const name = `us180-guard-${process.pid}-${Date.now()}.txt`;
    let turn = 0;
    mockChatTurn.mockImplementation(async () => {
      turn++;
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 'w1', toolName: 'fileWrite', args: { path: name, content: 'banked' } }], route: 'macf-local' };
      }
      return { text: 'Wrote the file.', toolCalls: [], route: 'macf-local' };
    });
    try {
      const result = await generateWithTools({
        systemPrompt: 'You are a test agent.',
        context: 'Write the file.',
        maxTokens: 500,
        agentId: 'execPM',
        orchestrationEvidenceCount: 0,
      });
      expect(result.toolResults.map((t) => t.result.ok)).toEqual([true]);
      expect(fs.readFileSync(path.join(SANDBOX, name), 'utf8')).toBe('banked');
    } finally {
      try { fs.unlinkSync(path.join(SANDBOX, name)); } catch { /* ignore */ }
    }
  });
});
