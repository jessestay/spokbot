// directive-lane.test.js — Phase 1 slice 2: the directive lane
// (engine/directiveLane.js).
//
// Diagnosis (your_files/spokbot-directive-diagnosis-2026-11-21.md, sec.6):
// during the soak, route attempts from the poller process stacked to 8
// in flight against a single-slot Ollama (-np 1 per model) on a 4-core
// box — every concurrent attempt multiplied every other attempt's
// latency until legs died at their 1,500s budgets. The lane is the
// poller process's single choke point for LLM-executing work:
//
//   - at most `cap` executions run at once, across ALL classes;
//   - 'directive' work (CEO/agent directives) is admitted ahead of
//     'board' work (roadblock routing, periodic generation) whenever a
//     slot frees — board work never starves a waiting directive;
//   - FIFO within a class; running work is never preempted;
//   - a failing execution releases its slot and propagates its error.
'use strict';

const { createDirectiveLane } = require('../directiveLane');

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const tick = () => new Promise(r => setImmediate(r));

describe('directive lane — concurrency cap', () => {
  test('never runs more than cap executions at once, across classes', async () => {
    const lane = createDirectiveLane({ cap: 2 });
    let concurrent = 0, maxConcurrent = 0, completed = 0;
    const job = (cls) => lane.run(cls, async () => {
      concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
      await tick(); await tick();
      concurrent--; completed++;
    });
    await Promise.all([
      job('directive'), job('board'), job('directive'),
      job('board'), job('directive'), job('board'),
    ]);
    expect(maxConcurrent).toBe(2);
    expect(completed).toBe(6);
  });

  test('cap defaults to 2', () => {
    expect(createDirectiveLane().stats().cap).toBe(2);
    expect(createDirectiveLane({}).stats().cap).toBe(2);
  });
});

describe('directive lane — priority', () => {
  test('a waiting directive is admitted before waiting board work when a slot frees', async () => {
    const lane = createDirectiveLane({ cap: 1 });
    const gate = deferred();
    const order = [];
    const first = lane.run('board', async () => { await gate.promise; order.push('first'); });
    await tick();
    const board = lane.run('board', async () => { order.push('board'); });
    const directive = lane.run('directive', async () => { order.push('directive'); });
    const board2 = lane.run('board', async () => { order.push('board2'); });
    gate.resolve();
    await Promise.all([first, board, directive, board2]);
    expect(order).toEqual(['first', 'directive', 'board', 'board2']);
  });

  test('FIFO within the directive class', async () => {
    const lane = createDirectiveLane({ cap: 1 });
    const gate = deferred();
    const order = [];
    const first = lane.run('directive', async () => { await gate.promise; order.push('first'); });
    await tick();
    const d1 = lane.run('directive', async () => { order.push('d1'); });
    const d2 = lane.run('directive', async () => { order.push('d2'); });
    gate.resolve();
    await Promise.all([first, d1, d2]);
    expect(order).toEqual(['first', 'd1', 'd2']);
  });

  test('unknown classes are treated as board work', async () => {
    const lane = createDirectiveLane({ cap: 1 });
    const gate = deferred();
    const order = [];
    const first = lane.run('board', async () => { await gate.promise; order.push('first'); });
    await tick();
    const other = lane.run('standup', async () => { order.push('other'); });
    const directive = lane.run('directive', async () => { order.push('directive'); });
    gate.resolve();
    await Promise.all([first, other, directive]);
    expect(order).toEqual(['first', 'directive', 'other']);
  });
});

describe('directive lane — failure handling and stats', () => {
  test('a rejecting execution propagates its error and releases the slot', async () => {
    const lane = createDirectiveLane({ cap: 1 });
    const boom = new Error('leg exploded');
    await expect(lane.run('directive', async () => { throw boom; })).rejects.toBe(boom);
    await expect(lane.run('directive', async () => 'recovered')).resolves.toBe('recovered');
    expect(lane.stats()).toMatchObject({ running: 0, queued: 0 });
  });

  test('stats report running and queued counts', async () => {
    const lane = createDirectiveLane({ cap: 1 });
    const gate = deferred();
    const first = lane.run('directive', async () => { await gate.promise; });
    await tick();
    const second = lane.run('board', async () => {});
    await tick();
    expect(lane.stats()).toMatchObject({ cap: 1, running: 1, queued: 1 });
    gate.resolve();
    await Promise.all([first, second]);
    expect(lane.stats()).toMatchObject({ running: 0, queued: 0 });
  });
});
