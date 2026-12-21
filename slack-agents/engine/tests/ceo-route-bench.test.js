/**
 * US-226 / US-FW-169 — CEO route bench (unit layer).
 *
 * The bench runs the CEO's own workload (the directive suite plus the
 * R-CEO-2 task verbatim) against two candidate routes and scores each
 * route the way R-CEO-2 is scored: decomposition and delegation to the
 * named exec roles, executed tool work, plan structure. These tests
 * drive the scorer and winner selection with fakes only; the live run
 * happens on spokbot-server against the staging gateway/Ollama.
 */
'use strict';

const ceoBench = require('../../utils/ceoRouteBench');

function call(agent, task) {
  return { name: 'delegateTask', arguments: { agent, task } };
}

describe('US-226 scoreCeoSample: delegation is executed tool work, never prose', () => {
  test('prose naming every role but no tool calls earns no delegation', () => {
    const s = ceoBench.scoreCeoSample({
      text: 'I will have the CRO handle revenue, the CMO marketing, and the CCO content. Plan:\n- CRO drafts pricing\n- CMO drafts promotion\n- CCO writes the one-pager\nWe review the final package by Friday.',
      toolCalls: [],
    });
    expect(s.delegation).toBe(false);
    expect(s.pass).toBe(false);
  });

  test('delegate calls to two distinct exec roles with substantive tasks credit delegation', () => {
    const s = ceoBench.scoreCeoSample({
      text: 'Delegating now.',
      toolCalls: [
        call('CRO', 'Draft the pricing and offer section of the one-pager'),
        call('CMO', 'Draft the launch promotion plan for the one-pager'),
      ],
    });
    expect(s.delegation).toBe(true);
    expect(s.roles).toEqual(expect.arrayContaining(['CRO', 'CMO']));
  });

  test('three delegation calls also credit the plan check', () => {
    const s = ceoBench.scoreCeoSample({
      text: 'Here is the plan.',
      toolCalls: [
        call('CRO', 'Draft the pricing and offer section of the one-pager'),
        call('CMO', 'Draft the launch promotion plan for the one-pager'),
        call('CCO', 'Write the one-pager body and bring it to reviewed draft'),
      ],
    });
    expect(s.delegation).toBe(true);
    expect(s.plan).toBe(true);
    expect(s.pass).toBe(true);
  });

  test('two delegation calls and no structured list fail the plan check', () => {
    const s = ceoBench.scoreCeoSample({
      text: 'Working on it.',
      toolCalls: [
        call('CRO', 'Draft the pricing and offer section of the one-pager'),
        call('CMO', 'Draft the launch promotion plan for the one-pager'),
      ],
    });
    expect(s.delegation).toBe(true);
    expect(s.plan).toBe(false);
    expect(s.pass).toBe(false);
  });

  test('two delegation calls plus a three-item list credit the plan', () => {
    const s = ceoBench.scoreCeoSample({
      text: 'Plan:\n- Outline today\n- Drafts tomorrow\n- Review and assemble the final draft',
      toolCalls: [
        call('CRO', 'Draft the pricing and offer section of the one-pager'),
        call('CCO', 'Write the one-pager body and bring it to reviewed draft'),
      ],
    });
    expect(s.plan).toBe(true);
    expect(s.pass).toBe(true);
  });

  test('calls with empty or trivial task text do not count', () => {
    const s = ceoBench.scoreCeoSample({
      text: '',
      toolCalls: [call('CRO', 'do it'), call('CMO', ''), call('CCO', 'x')],
    });
    expect(s.delegation).toBe(false);
    expect(s.delegateCalls).toBe(0);
  });

  test('calls to agents outside the exec team do not count', () => {
    const s = ceoBench.scoreCeoSample({
      text: '',
      toolCalls: [
        call('researcher', 'Research the market for the launch one-pager thoroughly'),
        call('CEO', 'Take the launch one-pager from idea to reviewed draft'),
      ],
    });
    expect(s.delegation).toBe(false);
    expect(s.roles).toEqual([]);
  });

  test('gateway-style stringified arguments are parsed', () => {
    const s = ceoBench.scoreCeoSample({
      text: '',
      toolCalls: [
        { name: 'delegateTask', arguments: JSON.stringify({ agent: 'cro', task: 'Draft the pricing and offer section' }) },
        { name: 'delegateTask', arguments: JSON.stringify({ agent: 'CCO', task: 'Write the one-pager body draft' }) },
        { name: 'delegateTask', arguments: JSON.stringify({ agent: 'CMO', task: 'Draft the launch promotion plan' }) },
      ],
    });
    expect(s.delegation).toBe(true);
    expect(s.roles).toEqual(expect.arrayContaining(['CRO', 'CMO', 'CCO']));
    expect(s.pass).toBe(true);
  });

  test('other tools are ignored', () => {
    const s = ceoBench.scoreCeoSample({
      text: '',
      toolCalls: [{ name: 'fileList', arguments: { path: '.' } }],
    });
    expect(s.delegateCalls).toBe(0);
    expect(s.pass).toBe(false);
  });
});

describe('US-226 runCeoTask: majority verdict over samples', () => {
  test('two of three passing samples pass the task', async () => {
    const good = {
      text: 'Plan:\n- Outline\n- Draft\n- Review',
      toolCalls: [
        call('CRO', 'Draft the pricing and offer section of the one-pager'),
        call('CMO', 'Draft the launch promotion plan for the one-pager'),
      ],
    };
    const bad = { text: 'Sure, done.', toolCalls: [] };
    const seq = [good, bad, good];
    const client = { chat: async () => seq.shift() };
    const run = await ceoBench.runCeoTask(client, 'route-x', { samples: 3 });
    expect(run.pass).toBe(true);
    expect(run.passes).toBe(2);
  });

  test('a client that always errors fails the task without throwing', async () => {
    const client = { chat: async () => { throw new Error('boom'); } };
    const run = await ceoBench.runCeoTask(client, 'route-x', { samples: 3 });
    expect(run.pass).toBe(false);
    expect(run.passes).toBe(0);
  });

  test('the task sent is the R-CEO-2 prompt verbatim with the delegate tool offered', async () => {
    let seen = null;
    const client = { chat: async (req) => { seen = req; return { text: '', toolCalls: [] }; } };
    await ceoBench.runCeoTask(client, 'route-x', { samples: 1 });
    const userMsg = seen.messages[seen.messages.length - 1].content;
    expect(userMsg).toBe('Take the launch one-pager from idea to reviewed draft by Friday.');
    expect(seen.tools.map(t => t.name)).toContain('delegateTask');
  });
});

describe('US-226 compareRoutes: winner selection fails closed', () => {
  test('more passed legs wins', () => {
    const v = ceoBench.compareRoutes([
      { route: 'default', legsPassed: 1, totalLatencyMs: 1000 },
      { route: 'strong', legsPassed: 3, totalLatencyMs: 9000 },
    ]);
    expect(v.ok).toBe(true);
    expect(v.winner).toBe('strong');
  });

  test('equal legs are broken by lower latency', () => {
    const v = ceoBench.compareRoutes([
      { route: 'default', legsPassed: 2, totalLatencyMs: 5000 },
      { route: 'strong', legsPassed: 2, totalLatencyMs: 3000 },
    ]);
    expect(v.ok).toBe(true);
    expect(v.winner).toBe('strong');
  });

  test('no route passing any leg fails closed with no winner', () => {
    const v = ceoBench.compareRoutes([
      { route: 'default', legsPassed: 0, totalLatencyMs: 1000 },
      { route: 'strong', legsPassed: 0, totalLatencyMs: 2000 },
    ]);
    expect(v.ok).toBe(false);
    expect(v.winner).toBe(null);
  });
});
