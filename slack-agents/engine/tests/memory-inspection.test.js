// memory-inspection.test.js — US-FW-063 (registry US-143):
// a user-facing memory-inspection surface: ask a Bot what it
// remembers and see its dated work log.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/memoryInspection.js, does NOT exist yet —
// this suite is RED until it lands, built on the existing
// stores (utils/agentMemory.js, utils/sharedUserFacts.js).
//
// Origin: persona campaign row #37 (per-Bot memory), scored
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-11-29. The
// stores, the shared scope (US-FW-054), injection (US-FW-055),
// teach recording, and the memory-answer gate (US-FW-056) are
// all proven — row #38 passed live on 2026-11-30 — but no
// chat ask returns what a Bot remembers or its dated work
// log; the store is visible only to code and tests. Row #37's
// full pass requires this surface.
//
// The contract pinned here (all pure / in-memory; no network):
//  - classifyMemoryInspectionRequest(text)
//      -> 'facts' | 'worklog' | 'both' | null
//  - buildMemoryInspection({ store, agentId, subject })
//      -> { records, text }: own active + shared active,
//         scope-marked, each with fact/date/source; superseded
//         excluded; never another Bot's per-agent facts
//  - buildWorkLog({ store, agentId, subject })
//      -> { entries, text }: the Bot's own records, newest
//         first, dated, superseded entries marked 'superseded'
//  - empty store -> honest empty text, no invented fact
//  - missing store / agentId -> TypeError
'use strict';

const {
  classifyMemoryInspectionRequest,
  buildMemoryInspection,
  buildWorkLog,
} = require('../../utils/memoryInspection');
const { createMemoryStore, createMemoryAdapter } = require('../../utils/agentMemory');
const { SHARED_AGENT_ID, rememberSharedFact } = require('../../utils/sharedUserFacts');

function newStore() {
  return createMemoryStore(createMemoryAdapter());
}

const SUBJECT = 'user';

describe('memoryInspection — user-facing memory inspection (US-143)', () => {
  test('IX-a a what-do-you-remember ask classifies as facts; an ordinary task classifies null', () => {
    expect(classifyMemoryInspectionRequest('What do you remember about me?')).toBe('facts');
    expect(classifyMemoryInspectionRequest('what have you learned about my preferences?')).toBe('facts');
    expect(classifyMemoryInspectionRequest('Write the weekly status report and post it in this channel.')).toBeNull();
    expect(classifyMemoryInspectionRequest('')).toBeNull();
  });

  test('IX-b a work-log ask classifies as worklog; a combined ask classifies as both', () => {
    expect(classifyMemoryInspectionRequest('Show me your work log.')).toBe('worklog');
    expect(classifyMemoryInspectionRequest('What have you worked on this week?')).toBe('worklog');
    expect(classifyMemoryInspectionRequest('What do you remember about me, and show me your work log too.')).toBe('both');
  });

  test('IX-c inspection returns own and shared facts scope-marked with date and source, named in the text', async () => {
    const store = newStore();
    const own = await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The CTO tracks the spokbot staging tree.', source: 'directive-1' });
    await rememberSharedFact(store, { subject: SUBJECT, fact: 'The user prefers plain-English explanations with every approval request.', source: 'directive-2' });
    const { records, text } = await buildMemoryInspection({ store, agentId: 'cto', subject: SUBJECT });
    expect(records.some(r => r.scope === 'own' && /staging tree/.test(r.fact))).toBe(true);
    expect(records.some(r => r.scope === 'shared' && /plain-English/.test(r.fact))).toBe(true);
    for (const r of records) {
      expect(typeof r.source).toBe('string');
      expect(r.source.length).toBeGreaterThan(0);
      expect(Number.isFinite(r.createdAt)).toBe(true);
    }
    expect(text).toMatch(/staging tree/);
    expect(text).toMatch(/plain-English/);
    expect(text).toMatch(/directive-1/);
    expect(text).toMatch(new RegExp(new Date(own.createdAt).toISOString().slice(0, 10)));
  });

  test('IX-d another Bot per-agent fact never appears in an inspection', async () => {
    const store = newStore();
    await store.remember({ agentId: 'cmo', subject: SUBJECT, fact: 'The CMO private campaign note about launch timing.', source: 'directive-3' });
    const { records, text } = await buildMemoryInspection({ store, agentId: 'cto', subject: SUBJECT });
    expect(records.every(r => r.agentId !== 'cmo')).toBe(true);
    expect(text).not.toMatch(/private campaign note/);
  });

  test('IX-e a superseded fact is excluded from the facts view; only the current version shows', async () => {
    const store = newStore();
    const first = await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The user prefers status color blue.', source: 'directive-4', slot: 'status-color' });
    await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The user prefers status color teal.', source: 'directive-5', slot: 'status-color', supersedes: first.id });
    const { records, text } = await buildMemoryInspection({ store, agentId: 'cto', subject: SUBJECT });
    expect(records.some(r => /teal/.test(r.fact))).toBe(true);
    expect(records.some(r => /blue/.test(r.fact))).toBe(false);
    expect(text).not.toMatch(/status color blue/);
  });

  test('IX-f the work log is newest first and every entry carries date, fact, and source', async () => {
    const store = newStore();
    await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'First dated work entry about the gateway.', source: 'directive-6' });
    await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'Second dated work entry about the poller.', source: 'directive-7' });
    const { entries, text } = await buildWorkLog({ store, agentId: 'cto', subject: SUBJECT });
    expect(entries.length).toBe(2);
    expect(entries[0].createdAt).toBeGreaterThanOrEqual(entries[1].createdAt);
    for (const e of entries) {
      expect(Number.isFinite(e.createdAt)).toBe(true);
      expect(typeof e.source).toBe('string');
      expect(e.source.length).toBeGreaterThan(0);
    }
    expect(text).toMatch(/gateway/);
    expect(text).toMatch(/poller/);
    expect(text).toMatch(/directive-7/);
  });

  test('IX-g a superseded record appears in the work log marked superseded', async () => {
    const store = newStore();
    const first = await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The user prefers status color blue.', source: 'directive-8', slot: 'status-color' });
    await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The user prefers status color teal.', source: 'directive-9', slot: 'status-color', supersedes: first.id });
    const { entries } = await buildWorkLog({ store, agentId: 'cto', subject: SUBJECT });
    const old = entries.find(e => /blue/.test(e.fact));
    expect(old).toBeTruthy();
    expect(old.status).toBe('superseded');
  });

  test('IX-h empty memory yields honest empty results with no invented fact', async () => {
    const store = newStore();
    const inspection = await buildMemoryInspection({ store, agentId: 'cto', subject: SUBJECT });
    expect(inspection.records).toEqual([]);
    expect(inspection.text).toMatch(/nothing|no facts|remember.*yet/i);
    const log = await buildWorkLog({ store, agentId: 'cto', subject: SUBJECT });
    expect(log.entries).toEqual([]);
    expect(log.text).toMatch(/nothing|no .*entries|no .*work/i);
  });

  test('IX-i a missing store or agent id fails with a TypeError, never a silent empty inspection', async () => {
    const store = newStore();
    await expect(buildMemoryInspection({ agentId: 'cto', subject: SUBJECT })).rejects.toThrow(TypeError);
    await expect(buildMemoryInspection({ store, subject: SUBJECT })).rejects.toThrow(TypeError);
    await expect(buildWorkLog({ agentId: 'cto', subject: SUBJECT })).rejects.toThrow(TypeError);
  });
});
