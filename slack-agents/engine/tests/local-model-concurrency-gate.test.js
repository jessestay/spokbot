'use strict';
// US-163 / US-FW-083 — local model concurrency gate. RED until utils/localModelGate.js lands.
const { createLocalModelGate, isLocalModel } = require('../../utils/localModelGate');
const tick = () => new Promise(r => setImmediate(r));
describe('US-163 local model concurrency gate', () => {
  test('LMG-a default limit runs only one local call at a time', async () => {
    const gate = createLocalModelGate({ queueTimeoutMs: 5000 });
    const order = [];
    let release; const held = new Promise(r => { release = r; });
    const p1 = gate.run(async () => { order.push('a-start'); await held; order.push('a-end'); });
    const p2 = gate.run(async () => { order.push('b-start'); });
    await tick(); await tick();
    expect(order).toEqual(['a-start']);
    release(); await p1; await p2;
    expect(order).toEqual(['a-start', 'a-end', 'b-start']);
  });
  test('LMG-b queued caller fails with local_gate_timeout', async () => {
    const gate = createLocalModelGate({ queueTimeoutMs: 30 });
    let release; const held = new Promise(r => { release = r; });
    const p1 = gate.run(async () => { await held; });
    await tick();
    await expect(gate.run(async () => {})).rejects.toThrow(/local_gate_timeout/);
    release(); await p1;
  });
  test('LMG-c a throwing call releases the gate', async () => {
    const gate = createLocalModelGate({ queueTimeoutMs: 5000 });
    await expect(gate.run(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(gate.run(async () => 'ok')).resolves.toBe('ok');
  });
  test('LMG-d cloud names are not local', () => {
    expect(isLocalModel('macf-smart-paid')).toBe(false);
    expect(isLocalModel('openrouter/some/model')).toBe(false);
  });
  test('LMG-e both local legs are local (shared single slot)', () => {
    expect(isLocalModel('macf-local-smart')).toBe(true);
    expect(isLocalModel('macf-local')).toBe(true);
    expect(isLocalModel('macf-cheap')).toBe(true);
    expect(isLocalModel('ollama_chat/qwen2.5:3b')).toBe(true);
  });
  test('LMG-f queued callers admitted FIFO', async () => {
    const gate = createLocalModelGate({ queueTimeoutMs: 5000 });
    const order = [];
    let release; const held = new Promise(r => { release = r; });
    const p0 = gate.run(async () => { await held; });
    const p1 = gate.run(async () => { order.push(1); });
    const p2 = gate.run(async () => { order.push(2); });
    await tick(); release(); await p0; await p1; await p2;
    expect(order).toEqual([1, 2]);
  });
});
