/**
 * finalize structured sub-work evidence (US-FW-099 / US-179, Gate 3).
 * Origin: US-178 probe scored 2026-12-10 03:20 — generation gate
 * allowed the parent as orchestration_work, postconditions verified
 * the file, but finalize dead-lettered it because its evidence check
 * never reads a completed sub-result's structured toolResults.
 * Tests-first; RED until directiveFinalize exports
 * assessVerifiableEvidence and the gate uses it.
 */
'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-fsw-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');
jest.mock('../collaboration', () => ({ suggestCollaboration: async () => {} }));
const finalize = require('../directiveFinalize');
const assess = (o) => finalize.assessVerifiableEvidence(o);
const PLAIN = 'The CMO completed the file step as requested.';
const sub = (result) => [{ agentId: 'cmo', result }];

describe('US-179 finalize structured sub-work', () => {
  test('FS-a exported', () => expect(typeof finalize.assessVerifiableEvidence).toBe('function'));
  test('FS-b completed sub fileWrite -> sub-result-work (exact probe shape)', () => {
    expect(assess({ responseText: PLAIN, parentReceiptCount: 0,
      subResults: sub({ completed: true, response: PLAIN, toolResults: [{ tool: 'fileWrite', result: { ok: true } }] }) }))
      .toEqual({ hasVerifiableEvidence: true, basis: 'sub-result-work' });
  });
  test('FS-c sub prose / bare taskId / marker only -> none', () => {
    expect(assess({ responseText: PLAIN, parentReceiptCount: 0,
      subResults: sub({ completed: true, response: PLAIN, taskId: 1828, evidence: 'done' }) }))
      .toEqual({ hasVerifiableEvidence: false, basis: null });
  });
  test('FS-d failed sub and failed-only tools -> none', () => {
    expect(assess({ responseText: PLAIN, parentReceiptCount: 0,
      subResults: sub({ completed: false, response: PLAIN, toolResults: [{ tool: 'fileWrite', result: { ok: true } }] }) }).hasVerifiableEvidence).toBe(false);
    expect(assess({ responseText: PLAIN, parentReceiptCount: 0,
      subResults: sub({ completed: true, response: PLAIN, toolResults: [{ tool: 'vikunjaComment', result: { ok: false } }] }) }).hasVerifiableEvidence).toBe(false);
  });
  test('FS-e response-text basis preserved', () => {
    expect(assess({ responseText: 'Posted https://example.com/x', parentReceiptCount: 0, subResults: [] }))
      .toEqual({ hasVerifiableEvidence: true, basis: 'response-text' });
  });
  test('FS-f tool-receipts basis preserved', () => {
    expect(assess({ responseText: PLAIN, parentReceiptCount: 2, subResults: [] }))
      .toEqual({ hasVerifiableEvidence: true, basis: 'tool-receipts' });
  });
  test('FS-g sub-result-text basis preserved', () => {
    expect(assess({ responseText: PLAIN, parentReceiptCount: 0,
      subResults: sub({ completed: true, response: 'See https://example.com/y' }) }))
      .toEqual({ hasVerifiableEvidence: true, basis: 'sub-result-text' });
  });
});
