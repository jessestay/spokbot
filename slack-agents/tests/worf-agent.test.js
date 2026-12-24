// tests/worf-agent.test.js — US-FW-205: Worf is a roster agent the
// directive poller can route to, and his deterministic remit commands
// execute without a model call.
//
// Written tests-first from stories/US-FW-205-worf-roster-agent.md.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-worf-test-'));
process.env.RAILWAY_VOLUME_MOUNT_PATH = TEST_DIR;

jest.mock('@anthropic-ai/sdk', () => jest.fn().mockImplementation(() => ({
  messages: { create: jest.fn().mockResolvedValue({ content: [{ text: 'mock' }] }) },
})));
jest.mock('node-cron', () => ({ schedule: jest.fn() }));

const { AGENTS, DELEGATION_TARGETS } = require('../config');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const worf = require('../agents/worf');

describe('US-FW-205 routing and registry', () => {
  test('AC1: "Worf" and his aliases resolve to the worf agent', () => {
    for (const name of ['worf', 'security', 'chiefsecurityofficer', 'securityofficer',
      'datasteward', 'privacyofficer', 'steward']) {
      expect(DELEGATION_TARGETS[name]).toBe('worf');
    }
  });

  test('AC2: the registry entry carries the charter and Jesse\'s rule verbatim', () => {
    expect(AGENTS.worf).toBeDefined();
    expect(AGENTS.worf.id).toBe('worf');
    expect(AGENTS.worf.systemPrompt).toContain(
      'All private data in Spokbot should go through worf first before deciding what to do with it',
    );
  });

  test('AC4: the module exposes the standard agent interface', () => {
    for (const fn of ['init', 'handleMention', 'handleDelegation', 'runAutonomous']) {
      expect(typeof worf[fn]).toBe('function');
    }
  });

  test('AC1: the shared header parser accepts a CEO directive addressed to Worf', () => {
    const m = parseDelegationForAgent('[from: CEO → Worf] policy classes', 'worf');
    expect(m).toBeTruthy();
    expect(m.request).toContain('policy classes');
    const alias = parseDelegationForAgent('[from: CEO → Security] policy classes', 'worf');
    expect(alias).toBeTruthy();
  });
});

describe('US-FW-205 deterministic remit commands', () => {
  test('AC5: "policy classes" answers from the gate policy with no model call', async () => {
    const res = await worf.handleRemitCommand('policy classes', {});
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('credentials');
    expect(res.reply).toContain('banking');
    expect(res.reply).toContain('owner-only');
  });

  test('AC8: "audit" summarizes the gate audit, metadata only', async () => {
    const entries = [
      { requesterRole: 'cmo', dataRef: 'POSTIZ_LOCAL_TOKEN', dataClass: 'credentials', action: 'use-credential', decision: 'allow', reason: 'credential_use_by_reference' },
      { requesterRole: 'cmo', dataRef: 'X', dataClass: 'credentials', action: 'publish', decision: 'deny', reason: 'credentials_never_publish' },
    ];
    const res = await worf.handleRemitCommand('recent audit', { auditEntries: entries });
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('allow');
    expect(res.reply).toContain('deny');
  });

  test('AC6: a structured decide request returns the gate decision as a receipt', async () => {
    const decideFn = jest.fn().mockResolvedValue({
      decision: 'deny', reason: 'credentials_never_publish', dataClass: 'credentials', action: 'publish',
    });
    const res = await worf.handleRemitCommand(
      'decide class=credentials action=publish ref=POSTIZ_LOCAL_TOKEN role=cmo purpose=post it',
      { decideFn },
    );
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('deny');
    expect(res.reply).toContain('credentials_never_publish');
    expect(decideFn).toHaveBeenCalledWith(expect.objectContaining({
      dataClass: 'credentials', action: 'publish', dataRef: 'POSTIZ_LOCAL_TOKEN', requesterRole: 'cmo',
    }), expect.anything());
  });

  test('AC7: a credential placement checks presence by name only and reports done', async () => {
    const decideFn = jest.fn().mockResolvedValue({ decision: 'allow', reason: 'credential_store_reference' });
    const res = await worf.handleRemitCommand('place credential POSTIZ_LOCAL_TOKEN', {
      decideFn,
      env: { POSTIZ_LOCAL_TOKEN: ['the', 'value', 'itself'].join('-') },
      requesterRole: 'ceo',
    });
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('done');
    expect(res.reply).not.toContain('the-value-itself');
  });

  test('AC7: a missing credential is a needs-you receipt, never a guess', async () => {
    const decideFn = jest.fn().mockResolvedValue({ decision: 'allow', reason: 'credential_store_reference' });
    const res = await worf.handleRemitCommand('place credential MISSING_TOKEN', {
      decideFn, env: {}, requesterRole: 'ceo',
    });
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('needs-you');
  });

  test('AC7: a gate denial makes the placement a blocked receipt', async () => {
    const decideFn = jest.fn().mockResolvedValue({ decision: 'deny', reason: 'gate_unreachable' });
    const res = await worf.handleRemitCommand('place credential POSTIZ_LOCAL_TOKEN', {
      decideFn, env: { POSTIZ_LOCAL_TOKEN: 'x' }, requesterRole: 'ceo',
    });
    expect(res.handled).toBe(true);
    expect(res.reply).toContain('blocked');
  });

  test('AC9: an unrecognized request is not swallowed by the deterministic layer', async () => {
    const res = await worf.handleRemitCommand('write me a poem about starships', {});
    expect(res.handled).toBe(false);
  });

  test('AC5/AC9: a full CEO directive executes through handleDelegation', async () => {
    const result = await worf.handleDelegation('[from: CEO → Worf] policy classes', new Set(), null, null);
    expect(result).toBeTruthy();
    expect(result.completed).toBe(true);
    expect(result.response).toContain('credentials');
    expect(result.agentId).toBe('worf');
  });

  test('a directive addressed to another agent is not Worf\'s', async () => {
    const result = await worf.handleDelegation('[from: CEO → CMO] policy classes', new Set(), null, null);
    expect(result).toBe(false);
  });
});
