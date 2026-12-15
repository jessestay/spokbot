// memory-injection-wiring.test.js — US-FW-055 (registry US-135):
// recalled memory (per-Bot + shared user facts) is wired into
// live agent generation, and completed tasks store what they learn.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/memoryInjection.js, does NOT exist yet —
// this suite is RED until it lands, built on the existing
// stores (utils/agentMemory.js, utils/sharedUserFacts.js).
//
// Origin: persona campaign rows #37 + #38 (2026-11-29). Both
// stores are real and tested, but nothing outside the memory
// modules/tests calls buildMemoryContext /
// buildSharedFactsContext, so no live generation ever receives
// a recalled fact and no completed task ever stores one.
//
// The contract pinned here (all pure / in-memory; no network):
//  - DEFAULT_SUBJECT names the default user subject
//  - buildMemoryInjection({ store, agentId, subject, query })
//    -> { text, records }: own + shared, scope-marked,
//       reference-data-only block; never another Bot's facts;
//       empty recall -> { text: '', records: [] }
//  - appendMemoryContext(context, injection)
//    -> context unchanged for an empty injection; otherwise
//       context followed by the injection block
//  - recordTaskMemory({ store, agentId, subject, source, text,
//       extractor }) -> ordinary extractor candidates stored in
//       the Bot's own scope; candidates marked shared:true
//       stored in the shared scope; extractor failure surfaces
'use strict';

const {
  DEFAULT_SUBJECT,
  buildMemoryInjection,
  appendMemoryContext,
  recordTaskMemory,
} = require('../../utils/memoryInjection');
const { createMemoryStore, createMemoryAdapter } = require('../../utils/agentMemory');
const { SHARED_AGENT_ID, rememberSharedFact } = require('../../utils/sharedUserFacts');

function newStore() {
  return createMemoryStore(createMemoryAdapter());
}

const SUBJECT = 'jesse';

describe('memoryInjection — wiring recalled memory into generation (US-135)', () => {
  test('MI-a injection contains the Bot own fact and a shared fact, marked reference-only', async () => {
    const store = newStore();
    await store.remember({ agentId: 'cto', subject: SUBJECT, fact: 'The CTO tracks the spokbot staging tree.', source: 'directive-1' });
    await rememberSharedFact(store, { subject: SUBJECT, fact: 'The user prefers plain-English explanations with every approval request.', source: 'directive-2' });
    const { text, records } = await buildMemoryInjection({ store, agentId: 'cto', subject: SUBJECT, query: 'plain-English approval staging' });
    expect(text).toMatch(/plain-English explanations/);
    expect(text).toMatch(/REFERENCE DATA ONLY/);
    expect(records.some(r => r.scope === 'shared')).toBe(true);
    expect(records.some(r => r.scope === 'own')).toBe(true);
  });

  test('MI-b another Bot per-agent fact is never injected', async () => {
    const store = newStore();
    await store.remember({ agentId: 'cmo', subject: SUBJECT, fact: 'The CMO private campaign note about plain-English approvals.', source: 'directive-3' });
    const { text, records } = await buildMemoryInjection({ store, agentId: 'cto', subject: SUBJECT, query: 'plain-English approvals campaign' });
    expect(text).not.toMatch(/private campaign note/);
    expect(records.every(r => r.agentId !== 'cmo')).toBe(true);
  });

  test('MI-c empty recall yields empty injection and appendMemoryContext is a no-op', async () => {
    const store = newStore();
    const injection = await buildMemoryInjection({ store, agentId: 'cto', subject: SUBJECT, query: 'anything at all' });
    expect(injection.text).toBe('');
    expect(injection.records).toEqual([]);
    const context = 'Original generation context.';
    expect(appendMemoryContext(context, injection)).toBe(context);
    expect(appendMemoryContext(context, '')).toBe(context);
  });

  test('MI-d appendMemoryContext puts the original context before the injection block', async () => {
    const store = newStore();
    await rememberSharedFact(store, { subject: SUBJECT, fact: 'The user prefers plain-English explanations.', source: 'directive-4' });
    const injection = await buildMemoryInjection({ store, agentId: 'lawyer', subject: SUBJECT, query: 'plain-English explanations' });
    const out = appendMemoryContext('Task context comes first.', injection);
    expect(out.indexOf('Task context comes first.')).toBe(0);
    expect(out.indexOf('plain-English explanations')).toBeGreaterThan('Task context comes first.'.length);
  });

  test('MI-e recordTaskMemory stores ordinary candidates own-scope and shared candidates shared-scope', async () => {
    const store = newStore();
    const extractor = async () => ([
      { fact: 'The CTO learned the staging gateway serves three local legs.' },
      { fact: 'The user prefers plain-English explanations with every approval request.', shared: true },
    ]);
    await recordTaskMemory({ store, agentId: 'cto', subject: SUBJECT, source: 'directive-5', text: 'completed task text', extractor });
    const own = await store.listRecords({ agentId: 'cto', subject: SUBJECT });
    expect(own.some(r => /three local legs/.test(r.fact))).toBe(true);
    expect(own.some(r => /plain-English/.test(r.fact))).toBe(false);
    const shared = await store.listRecords({ agentId: SHARED_AGENT_ID, subject: SUBJECT });
    expect(shared.some(r => /plain-English/.test(r.fact))).toBe(true);
  });

  test('MI-f a shared candidate recorded by one Bot appears in another Bot injection', async () => {
    const store = newStore();
    const extractor = async () => ([
      { fact: 'The user wants buttons with every approval request.', shared: true },
    ]);
    await recordTaskMemory({ store, agentId: 'cto', subject: SUBJECT, source: 'directive-6', text: 'completed task text', extractor });
    const { text } = await buildMemoryInjection({ store, agentId: 'cmo', subject: SUBJECT, query: 'buttons approval request' });
    expect(text).toMatch(/buttons with every approval request/);
  });

  test('MI-g an extractor failure surfaces instead of being swallowed', async () => {
    const store = newStore();
    const extractor = async () => { throw new Error('extractor boom'); };
    await expect(recordTaskMemory({ store, agentId: 'cto', subject: SUBJECT, source: 'directive-7', text: 'x', extractor }))
      .rejects.toThrow(/extractor boom/);
  });

  test('MI-h the default subject agrees between record and injection when omitted', async () => {
    expect(typeof DEFAULT_SUBJECT).toBe('string');
    expect(DEFAULT_SUBJECT.length).toBeGreaterThan(0);
    const store = newStore();
    const extractor = async () => ([
      { fact: 'The user prefers plain-English explanations by default.', shared: true },
    ]);
    await recordTaskMemory({ store, agentId: 'cto', source: 'directive-8', text: 'completed task text', extractor });
    const { text } = await buildMemoryInjection({ store, agentId: 'lawyer', query: 'plain-English explanations default' });
    expect(text).toMatch(/plain-English explanations by default/);
  });
});
