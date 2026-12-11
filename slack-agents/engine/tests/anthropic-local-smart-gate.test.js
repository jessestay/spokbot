// anthropic-local-smart-gate.test.js — Phase 1 slice 2: the #807 quality
// gate's LOCAL_ROUTES set in utils/anthropic.js must include
// 'macf-local-smart'.
//
// Slice 1 fixed the same omission in utils/litellm.js (isLocalRoute) and
// flagged this adjacent gap: anthropic.js keeps its OWN set for the #807
// gate (a local route's final answer may only finalize on verifiable
// tool work; a local text-only answer is no_result). The set was
// {macf-local, macf-cheap} — so a text-only final answer from
// macf-local-smart, the PRIMARY leg of the local-first profile (the leg
// the soak's directives actually ran on), escaped the gate entirely and
// could be stamped a completion on a small model's say-so.
//
// Harness mirrors kernel-p1-gate.test.js (litellm mocked).

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'local-smart-gate-'));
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

const { generateWithTools } = require('../../utils/anthropic');
const { SANDBOX } = require('../../utils/agentTools');

beforeEach(() => { mockChat.mockReset(); mockChatTurn.mockReset(); });
afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });

describe('Phase 1 slice 2 — #807 gate covers macf-local-smart', () => {
  test('macf-local-smart + text-only answer + tools offered -> no_result, never done', async () => {
    mockChatTurn.mockImplementation(async () => ({ text: 'Here is my summary, trust me.', toolCalls: [], route: 'macf-local-smart' }));
    const result = await generateWithTools({
      systemPrompt: 'You are a test agent.', context: 'Write a summary file.',
      maxTokens: 500, agentId: 'cto', taskId: 2101,
    });
    expect(result.ok).toBe(false);
    expect(result.errorClass).toBe('no_result');
    expect(result.response).toBeNull();
    expect(result.localRoute).toBe(true);
  });

  test('macf-local-smart + executed tool call + final text -> done, stamped localRoute', async () => {
    const name = `local-smart-gate-${Date.now()}.txt`;
    let turn = 0;
    mockChatTurn.mockImplementation(async () => {
      turn++;
      if (turn === 1) {
        return { text: '', toolCalls: [{ id: 'g1', toolName: 'fileWrite', args: { path: name, content: 'written by local-smart route' } }], route: 'macf-local-smart' };
      }
      return { text: 'File written. [DEMO]', toolCalls: [], route: 'macf-local-smart' };
    });
    const result = await generateWithTools({
      systemPrompt: 'You are a test agent.', context: 'Write the file.',
      maxTokens: 500, agentId: 'cto', taskId: 2101,
    });
    expect(result.response).toMatch(/File written/);
    expect(result.localRoute).toBe(true);
    expect(result.toolResults[0].result.ok).toBe(true);
    expect(fs.readFileSync(path.join(SANDBOX, name), 'utf8')).toBe('written by local-smart route');
    fs.unlinkSync(path.join(SANDBOX, name));
  });
});
