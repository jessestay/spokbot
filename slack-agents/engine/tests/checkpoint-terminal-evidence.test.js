'use strict';
// US-167 / US-FW-087 — a terminal checkpoint whose recorded outcome carries
// no evidence must not short-circuit retries. RED until
// hasCheckpointEvidence + assessTerminalOutcome land in
// utils/checkpointResumeGuard.js and generateWithTools wires them in.
const guard = require('../../utils/checkpointResumeGuard');
const { hasCheckpointEvidence, assessTerminalOutcome } = guard;

// The re-run 11 shape (2026-12-07, 15:20 scoring entry): terminal done,
// a non-empty recorded response, and an attempt that recorded no tool
// executions — every retry returned this outcome with no model call.
const rerun11Shape = {
  status: 'done',
  response: 'The launch one-pager work is complete.',
  messages: [
    { role: 'user', content: 'Take the launch one-pager from idea to reviewed draft by Friday.' },
    { role: 'assistant', content: 'The launch one-pager work is complete.' },
  ],
  toolResults: [],
};

const okToolResult = { tool: 'fileWrite', args: { path: 'one-pager.md' }, result: { ok: true } };
const okReceipt = { tool: 'vikunjaComment', status: 'ok', artifacts: [{ kind: 'comment', ref: '1697' }] };
const failedToolResult = { tool: 'fileRead', args: { path: 'missing.md' }, result: { ok: false } };
const failedReceipt = { tool: 'webFetch', status: 'error', artifacts: [] };

describe('US-167 terminal checkpoint evidence', () => {
  test('TE-a evidence-backed terminal outcome (generateWithTools tool-result shape)', () => {
    const cp = { ...rerun11Shape, toolResults: [okToolResult] };
    expect(hasCheckpointEvidence(cp)).toBe(true);
    expect(assessTerminalOutcome(cp)).toBe('evidence-backed');
  });

  test('TE-b evidence-backed terminal outcome (engine receipt shape)', () => {
    const cp = { ...rerun11Shape, toolResults: [failedToolResult, okReceipt] };
    expect(hasCheckpointEvidence(cp)).toBe(true);
    expect(assessTerminalOutcome(cp)).toBe('evidence-backed');
  });

  test('TE-c the re-run 11 shape is evidence-free', () => {
    expect(hasCheckpointEvidence(rerun11Shape)).toBe(false);
    expect(assessTerminalOutcome(rerun11Shape)).toBe('evidence-free');
  });

  test('TE-d missing tool results are evidence-free, not evidence', () => {
    const cp = { status: 'done', response: 'Done.', messages: rerun11Shape.messages };
    expect(hasCheckpointEvidence(cp)).toBe(false);
    expect(assessTerminalOutcome(cp)).toBe('evidence-free');
    const cancelled = { ...cp, status: 'cancelled' };
    expect(assessTerminalOutcome(cancelled)).toBe('evidence-free');
    const dead = { ...cp, status: 'permanently_dead' };
    expect(assessTerminalOutcome(dead)).toBe('evidence-free');
  });

  test('TE-e failed-only tool results are not evidence', () => {
    const cp = { ...rerun11Shape, toolResults: [failedToolResult, failedReceipt] };
    expect(hasCheckpointEvidence(cp)).toBe(false);
    expect(assessTerminalOutcome(cp)).toBe('evidence-free');
  });

  test('TE-f a terminal checkpoint with no recorded response is no-outcome', () => {
    expect(assessTerminalOutcome({ status: 'done', toolResults: [okToolResult] })).toBe('no-outcome');
    expect(assessTerminalOutcome({ status: 'done', response: '', toolResults: [] })).toBe('no-outcome');
    expect(assessTerminalOutcome({ status: 'done', response: '   ', toolResults: [] })).toBe('no-outcome');
  });

  test('TE-g a non-terminal checkpoint is not-terminal regardless of evidence', () => {
    expect(assessTerminalOutcome({ status: 'running', response: 'Partial.', toolResults: [] })).toBe('not-terminal');
    expect(assessTerminalOutcome({ status: 'running', response: 'Partial.', toolResults: [okToolResult] })).toBe('not-terminal');
    expect(assessTerminalOutcome({})).toBe('not-terminal');
    expect(assessTerminalOutcome(null)).toBe('not-terminal');
  });

  test('TE-h malformed tool results never count as evidence and never throw', () => {
    const cp = { ...rerun11Shape, toolResults: [null, 'ok', 42, {}, { result: null }, { result: { ok: 'true' } }, { status: 'OK' }] };
    expect(hasCheckpointEvidence(cp)).toBe(false);
    expect(assessTerminalOutcome(cp)).toBe('evidence-free');
    expect(hasCheckpointEvidence(null)).toBe(false);
    expect(hasCheckpointEvidence({ toolResults: 'not-an-array' })).toBe(false);
  });

  test('TE-i the caller checkpoint is never mutated', () => {
    const cp = JSON.parse(JSON.stringify({ ...rerun11Shape, toolResults: [okToolResult] }));
    const before = JSON.stringify(cp);
    hasCheckpointEvidence(cp);
    assessTerminalOutcome(cp);
    expect(JSON.stringify(cp)).toBe(before);
  });
});
