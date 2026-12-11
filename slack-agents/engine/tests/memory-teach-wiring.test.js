// US-FW-055 / US-135 (record-side live wiring): a completed directive
// that explicitly teaches a fact must actually store it — the missing
// half of the memory-injection wiring (the recall side landed Nov 29
// 21:20; recordTaskMemory existed but no live code ever called it).
//
// The live extractor is deterministic (no extra model call — staging
// latency is already the Gate 3 critical path): only explicit teach
// statements count. Incidental uses of "remember" extract nothing.
'use strict';

const mi = require('../../utils/memoryInjection');
const { createMemoryStore, createMemoryAdapter } = require('../../utils/agentMemory');
const { SHARED_AGENT_ID } = require('../../utils/sharedUserFacts');

function freshStore() {
  return createMemoryStore(createMemoryAdapter());
}

describe('US-135 record-side wiring: explicit teach extraction', () => {
  test('TW-a: "Remember for all Bots: <fact>" extracts a shared candidate', () => {
    const cands = mi.extractExplicitTeachCandidates(
      'Remember for all Bots: the user prefers plain-English explanations with every approval request.');
    expect(cands).toHaveLength(1);
    expect(cands[0].shared).toBe(true);
    expect(cands[0].fact).toContain('plain-English explanations');
  });

  test('TW-b: "Please remember: <fact>" with no shared marker extracts an own-scope candidate', () => {
    const cands = mi.extractExplicitTeachCandidates(
      'Please remember: the staging board review happens on Fridays.');
    expect(cands).toHaveLength(1);
    expect(cands[0].shared).toBeFalsy();
    expect(cands[0].fact).toContain('staging board review');
  });

  test('TW-c: a user fact taught without a marker is shared (facts about the user belong to every Bot)', () => {
    const cands = mi.extractExplicitTeachCandidates(
      'Remember: Jesse prefers short status updates.');
    expect(cands).toHaveLength(1);
    expect(cands[0].shared).toBe(true);
  });

  test('TW-d: incidental "remember" extracts nothing', () => {
    expect(mi.extractExplicitTeachCandidates('I remember when the board was quiet last week.')).toEqual([]);
    expect(mi.extractExplicitTeachCandidates('Write a summary of the board state.')).toEqual([]);
    expect(mi.extractExplicitTeachCandidates('')).toEqual([]);
  });

  test('TW-i: a teach statement after an engine header is still extracted', () => {
    const cands = mi.extractExplicitTeachCandidates(
      '[from: CEO → CTO] Remember for all Bots: the user prefers status updates that lead with the score.');
    expect(cands).toHaveLength(1);
    expect(cands[0].shared).toBe(true);
    expect(cands[0].fact).toContain('lead with the score');
  });

  test('TW-e: "just for you" keeps a taught fact own-scope even when it names the user', () => {
    const cands = mi.extractExplicitTeachCandidates(
      'Remember, just for you: Jesse likes the standup draft before anyone else sees it.');
    expect(cands).toHaveLength(1);
    expect(cands[0].shared).toBe(false);
  });
});

describe('US-135 record-side wiring: recordExplicitTeach stores through recordTaskMemory', () => {
  test('TW-f: a shared teach recorded from one Bot is injected for a different Bot', async () => {
    const store = freshStore();
    const { stored } = await mi.recordExplicitTeach({
      store, agentId: 'cto', source: 'directive:teach-1',
      text: 'Remember for all Bots: the user prefers plain-English explanations with every approval request.',
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].agentId).toBe(SHARED_AGENT_ID);
    const injection = await mi.buildMemoryInjection({ store, agentId: 'lawyer', query: 'approval request' });
    expect(injection.text).toContain('plain-English explanations');
    expect(injection.records.some(r => r.scope === 'shared')).toBe(true);
  });

  test('TW-g: an own-scope teach is NOT injected for a different Bot', async () => {
    const store = freshStore();
    await mi.recordExplicitTeach({
      store, agentId: 'cto', source: 'directive:teach-2',
      text: 'Please remember: the staging board review happens on Fridays.',
    });
    const other = await mi.buildMemoryInjection({ store, agentId: 'lawyer', query: 'board review' });
    expect(other.text).not.toContain('staging board review');
    const own = await mi.buildMemoryInjection({ store, agentId: 'cto', query: 'board review' });
    expect(own.text).toContain('staging board review');
  });

  test('TW-h: a directive with no teach statement stores nothing and does not throw', async () => {
    const store = freshStore();
    const { stored } = await mi.recordExplicitTeach({
      store, agentId: 'cto', source: 'directive:plain-1',
      text: 'Summarize the board state for the standup.',
    });
    expect(stored).toEqual([]);
  });
});
