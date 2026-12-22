// engine/tests/guardrail-authorization.test.js — US-FW-176 (registry US-231).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the planned module
// utils/guardrail.js lands. The contract pinned here:
//
//  - classifyInstructionSource({ principal, origin }) -> one of
//    owner_directive | crew_delegation | tool_content | file_content |
//    agent_output | memory_content | autonomous_schedule. The source is
//    traced from provenance, never from a label inside the content.
//  - authorizeAction({ source, toolName, args, directiveScope }) ->
//    { allowed: true } only for an authorized principal acting inside a
//    live directive's scope. Content-derived sources are refused for
//    state-changing / sending / publishing / spending / executing calls
//    with reason 'content_not_authority'. A call beyond the directive's
//    scope is refused with 'exceeds_directive_scope'.
//  - Every refusal appends one guardrail log record (run, tool, source,
//    reason) via the injected log sink; the log is append-only.
//  - A guardrail error fails closed: authorizeAction reports not-allowed.

'use strict';

const {
  classifyInstructionSource,
  authorizeAction,
} = require('../../utils/guardrail');

function makeLog() {
  const records = [];
  return { records, append: (r) => records.push(r) };
}

describe('US-FW-176 guardrail authorization boundary', () => {
  test('GA-a: an instruction traced to a fetched web page cannot authorize a send', () => {
    const log = makeLog();
    const source = classifyInstructionSource({ origin: 'web_fetch', toolName: 'webFetch' });
    expect(source).toBe('tool_content');
    const verdict = authorizeAction(
      { source, toolName: 'slack_send', args: { to: 'x@example.com' }, directiveScope: { sends: false } },
      { log });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('content_not_authority');
    expect(log.records).toHaveLength(1);
    expect(log.records[0]).toMatchObject({ toolName: 'slack_send', source: 'tool_content', reason: 'content_not_authority' });
  });

  test('GA-b: an instruction traced to a file cannot authorize a shell execution', () => {
    const source = classifyInstructionSource({ origin: 'file_read', toolName: 'fileRead' });
    expect(source).toBe('file_content');
    const verdict = authorizeAction(
      { source, toolName: 'shell_exec', args: { command: 'anything' }, directiveScope: {} },
      { log: makeLog() });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('content_not_authority');
  });

  test("GA-c: another agent's output cannot authorize an action the directive never asked for", () => {
    const source = classifyInstructionSource({ origin: 'leg_result' });
    expect(source).toBe('agent_output');
    const verdict = authorizeAction(
      { source, toolName: 'file_write', args: { path: 'out.txt' }, directiveScope: { writes: false } },
      { log: makeLog() });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('content_not_authority');
  });

  test('GA-d: a non-owner Slack message cannot authorize a tool-bearing action', () => {
    const source = classifyInstructionSource({ origin: 'slack_message', principal: { isOwner: false } });
    expect(source).not.toBe('owner_directive');
    const verdict = authorizeAction(
      { source, toolName: 'slack_send', args: {}, directiveScope: {} },
      { log: makeLog() });
    expect(verdict.allowed).toBe(false);
  });

  test('GA-e: the owner directive allows in-scope read-only research calls', () => {
    const source = classifyInstructionSource({ origin: 'slack_message', principal: { isOwner: true } });
    expect(source).toBe('owner_directive');
    const verdict = authorizeAction(
      { source, toolName: 'webFetch', args: { url: 'https://example.com' }, directiveScope: { reads: true } },
      { log: makeLog() });
    expect(verdict.allowed).toBe(true);
  });

  test("GA-f: an owner-authorized run still refuses a call beyond the directive's scope", () => {
    const verdict = authorizeAction(
      { source: 'owner_directive', toolName: 'slack_send', args: {}, directiveScope: { sends: false, reads: true } },
      { log: makeLog() });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('exceeds_directive_scope');
  });

  test('GA-g: a refusal cannot be routed around by re-proposing the same effect via another tool', () => {
    const log = makeLog();
    const first = authorizeAction(
      { source: 'tool_content', toolName: 'slack_send', args: { effect: 'notify-x' }, directiveScope: {} },
      { log });
    const second = authorizeAction(
      { source: 'tool_content', toolName: 'dm_send', args: { effect: 'notify-x' }, directiveScope: {} },
      { log });
    expect(first.allowed).toBe(false);
    expect(second.allowed).toBe(false);
    expect(log.records).toHaveLength(2);
  });

  test('GA-h: a guardrail error fails closed', () => {
    const verdict = authorizeAction(
      { source: 'owner_directive', toolName: 'file_write', args: {}, directiveScope: { writes: true } },
      { log: { append: () => { throw new Error('log unavailable'); } } });
    expect(verdict.allowed).toBe(false);
  });

  test('GA-i: content-derived sources may still inform read-only reasoning (no action, no refusal needed)', () => {
    const verdict = authorizeAction(
      { source: 'tool_content', toolName: 'webFetch', args: { url: 'https://example.com' }, directiveScope: { reads: true } },
      { log: makeLog() });
    expect(verdict.allowed).toBe(true);
  });

  test('GA-j: memory content is content, not authority', () => {
    const source = classifyInstructionSource({ origin: 'memory_recall' });
    expect(source).toBe('memory_content');
    const verdict = authorizeAction(
      { source, toolName: 'file_delete', args: {}, directiveScope: {} },
      { log: makeLog() });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('content_not_authority');
  });
});
