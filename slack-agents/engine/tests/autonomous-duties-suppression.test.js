// autonomous-duties-suppression.test.js — Phase 1 slice 2: agent
// autonomous duties must not arm inside a directive-poll cycle.
//
// Live evidence (staging battery A, Nov 21, 2026): the poller wires
// every agent module for the delegation relay (directivePoll.js calls
// each agent's init). jobcoach.init arms a startup search 60s after
// init; execPM.init arms a startup health check after 30s. A poll
// cycle is a short-lived process, so those startup duties fire
// exactly when a cycle runs long — i.e. exactly while a directive is
// executing — and the duty's LLM call queues on the same single-slot
// local model as the directive. Battery A's first leg timed out at
// 600s with the jobcoach scan queued ahead of it.
//
// The contract (utils/autonomousDuties.js): autonomous duties arm
// only when MACF_AUTONOMOUS_DUTIES is not 'off'. The long-lived
// hosts (index.js, runStandalone) never set it, so duties run there
// as always. directivePoll sets it to 'off' for its cycle process
// before wiring agents: in the poller, directives own the model.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-autonomy-'));
process.env.MACF_STATE_DIR = TMP;
delete process.env.VIKUNJA_TOKEN;

jest.mock('node-cron', () => ({ schedule: jest.fn() }));
jest.mock('../../utils/anthropic', () => ({
  generateReport: jest.fn(async () => 'mock report'),
  generateProactivePost: jest.fn(async () => ''),
  generateWithTools: jest.fn(async () => ({ response: '', toolResults: [], toolsUsed: [] })),
}));
jest.mock('../../utils/gofundme', () => ({ fetchDonationTotal: jest.fn(async () => null) }));
jest.mock('../../utils/github', () => ({
  getLatestCommit: jest.fn(async () => null),
  getRecentlyMergedPRs: jest.fn(async () => []),
}));

const fakeApp = () => ({ client: { chat: { postMessage: jest.fn(async () => ({ ts: '1700000000.000001' })) } } });

function load(modPath) {
  jest.resetModules();
  return {
    mod: require(modPath),
    cron: require('node-cron'),
    anthropic: require('../../utils/anthropic'),
    gofundme: require('../../utils/gofundme'),
  };
}

afterEach(() => {
  delete process.env.MACF_AUTONOMOUS_DUTIES;
  jest.useRealTimers();
});
afterAll(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} });

describe('the gate helper', () => {
  test('enabled unless MACF_AUTONOMOUS_DUTIES is exactly "off"', () => {
    const { autonomousDutiesEnabled } = require('../../utils/autonomousDuties');
    delete process.env.MACF_AUTONOMOUS_DUTIES;
    expect(autonomousDutiesEnabled()).toBe(true);
    process.env.MACF_AUTONOMOUS_DUTIES = 'on';
    expect(autonomousDutiesEnabled()).toBe(true);
    process.env.MACF_AUTONOMOUS_DUTIES = 'off';
    expect(autonomousDutiesEnabled()).toBe(false);
  });
});

describe('jobcoach', () => {
  test('MACF_AUTONOMOUS_DUTIES=off: init arms no crons and the 60s startup search never fires', async () => {
    process.env.MACF_AUTONOMOUS_DUTIES = 'off';
    jest.useFakeTimers();
    const { mod, cron, anthropic } = load('../../agents/jobcoach');
    mod.init(fakeApp());
    expect(cron.schedule).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(61_000);
    expect(anthropic.generateReport).not.toHaveBeenCalled();
  });

  test('default (host process): init arms its crons and the startup search fires', async () => {
    delete process.env.MACF_AUTONOMOUS_DUTIES;
    jest.useFakeTimers();
    const { mod, cron, anthropic } = load('../../agents/jobcoach');
    mod.init(fakeApp());
    expect(cron.schedule).toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(61_000);
    expect(anthropic.generateReport).toHaveBeenCalled();
  });
});

describe('execPM', () => {
  test('MACF_AUTONOMOUS_DUTIES=off: init arms no crons and the 30s startup health check never fires', async () => {
    process.env.MACF_AUTONOMOUS_DUTIES = 'off';
    jest.useFakeTimers();
    const { mod, cron, gofundme } = load('../../agents/execPM');
    mod.init(fakeApp());
    expect(cron.schedule).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(31_000);
    expect(gofundme.fetchDonationTotal).not.toHaveBeenCalled();
  });

  test('default (host process): init arms its crons and the startup health check fires', async () => {
    delete process.env.MACF_AUTONOMOUS_DUTIES;
    jest.useFakeTimers();
    const { mod, cron, gofundme } = load('../../agents/execPM');
    mod.init(fakeApp());
    expect(cron.schedule).toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(31_000);
    expect(gofundme.fetchDonationTotal).toHaveBeenCalled();
  });
});
