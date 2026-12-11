// shared-user-facts.test.js — US-FW-054 (registry US-134):
// a small set of user facts is shared across all Bots.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/sharedUserFacts.js, does NOT exist yet —
// this suite is RED until it lands, built on the existing
// per-agent memory store (utils/agentMemory.js).
//
// Origin: persona campaign row #38 (2026-11-29 07:20 run)
// scored FAILS, a regression on a claimed 'have' row.
// agentMemory recall is scoped per agent BY DESIGN (the
// durable-e2 scoping test, US-E1.3, states other agents'
// records are invisible) and no shared/global user-facts
// store exists in utils/ or engine/. A fact taught to one
// Bot is not known to another through any layer.
//
// The contract pinned here (all pure / in-memory; no network):
//  - SHARED_AGENT_ID names the one shared scope, stored in
//    the agentMemory store under that scope so dedupe,
//    supersession, provenance and PII redaction apply.
//  - rememberSharedFact(store, { subject, fact, source, slot })
//  - recallSharedFacts(store, { subject, query, limit })
//    -> the shared scope's ACTIVE records for the subject
//  - recallForAgent(store, { agentId, subject, query, limit })
//    -> own records (scope 'own') + shared records
//       (scope 'shared'); never another agent's records
//  - buildSharedFactsContext(store, { agentId, subject, query })
//    -> delimited reference-data-only block
'use strict';

const {
  SHARED_AGENT_ID,
  rememberSharedFact,
  recallSharedFacts,
  recallForAgent,
  buildSharedFactsContext,
} = require('../../utils/sharedUserFacts');
const { createMemoryStore, createMemoryAdapter } = require('../../utils/agentMemory');

function newStore() {
  return createMemoryStore(createMemoryAdapter());
}

const SUBJECT = 'jesse';

describe('sharedUserFacts — cross-Bot sharing (US-134)', () => {
  test('SF-a a shared fact stored while one Bot works is recalled by a different Bot', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user prefers plain-English explanations with every approval request.',
      source: 'directive-cto-1',
    });
    const forCmo = await recallForAgent(store, { agentId: 'cmo', subject: SUBJECT, query: 'approval request explanations' });
    expect(forCmo.some(r => r.scope === 'shared' && /plain-English/.test(r.fact))).toBe(true);
  });

  test('SF-b a per-agent fact is NOT visible to another Bot through recallForAgent', async () => {
    const store = newStore();
    await store.remember({
      agentId: 'cto',
      subject: SUBJECT,
      fact: 'The user asked the CTO to watch the staging latency numbers.',
      source: 'directive-cto-2',
    });
    const forCmo = await recallForAgent(store, { agentId: 'cmo', subject: SUBJECT, query: 'staging latency' });
    expect(forCmo.some(r => /staging latency/.test(r.fact))).toBe(false);
    const forCto = await recallForAgent(store, { agentId: 'cto', subject: SUBJECT, query: 'staging latency' });
    expect(forCto.some(r => r.scope === 'own' && /staging latency/.test(r.fact))).toBe(true);
  });

  test('SF-c a superseded shared fact is not recalled; its active successor is', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user is based in the Pacific timezone.',
      source: 'directive-1',
      slot: 'timezone',
    });
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user is based in the Mountain timezone.',
      source: 'directive-2',
      slot: 'timezone',
    });
    const shared = await recallSharedFacts(store, { subject: SUBJECT, query: 'timezone based' });
    expect(shared.some(r => /Mountain/.test(r.fact))).toBe(true);
    expect(shared.some(r => /Pacific/.test(r.fact))).toBe(false);
  });

  test('SF-d storing the same shared fact twice dedupes into one record with both sources', async () => {
    const store = newStore();
    const fact = 'The user wants launch posts held until he makes the promotion call.';
    await rememberSharedFact(store, { subject: SUBJECT, fact, source: 'directive-a' });
    await rememberSharedFact(store, { subject: SUBJECT, fact, source: 'directive-b' });
    const shared = await recallSharedFacts(store, { subject: SUBJECT, query: 'launch posts promotion call' });
    const matches = shared.filter(r => /promotion call/.test(r.fact));
    expect(matches).toHaveLength(1);
    expect(matches[0].sources).toEqual(expect.arrayContaining(['directive-a', 'directive-b']));
  });

  test('SF-e PII in a shared fact is redacted before storage and recall', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user can be reached at jesse.private@example.com for approvals.',
      source: 'directive-3',
    });
    const shared = await recallSharedFacts(store, { subject: SUBJECT, query: 'reached approvals' });
    expect(shared.length).toBeGreaterThan(0);
    expect(shared.some(r => /jesse\.private@example\.com/.test(r.fact))).toBe(false);
    expect(shared.some(r => /\[redacted\]/.test(r.fact))).toBe(true);
  });

  test('SF-f shared records carry the shared scope identity and their provenance', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user runs the crew from Slack.',
      source: 'directive-4',
    });
    const shared = await recallSharedFacts(store, { subject: SUBJECT, query: 'crew Slack' });
    expect(shared.length).toBeGreaterThan(0);
    expect(shared[0].agentId).toBe(SHARED_AGENT_ID);
    expect(shared[0].source).toBe('directive-4');
  });

  test('SF-g shared recall is scoped by subject', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user prefers morning standups.',
      source: 'directive-5',
    });
    const other = await recallSharedFacts(store, { subject: 'someone-else', query: 'morning standups' });
    expect(other).toHaveLength(0);
  });

  test('SF-h the merged context block holds shared + own facts, is reference-only, and excludes other Bots', async () => {
    const store = newStore();
    await rememberSharedFact(store, {
      subject: SUBJECT,
      fact: 'The user wants every fix verified in staging before it is reported done.',
      source: 'directive-6',
    });
    await store.remember({
      agentId: 'cto',
      subject: SUBJECT,
      fact: 'The CTO is tracking the staging gateway rotation.',
      source: 'directive-7',
    });
    await store.remember({
      agentId: 'cmo',
      subject: SUBJECT,
      fact: 'The CMO is drafting a launch teaser in private.',
      source: 'directive-8',
    });
    const block = await buildSharedFactsContext(store, { agentId: 'cto', subject: SUBJECT, query: 'staging verified gateway' });
    expect(typeof block).toBe('string');
    expect(block).toMatch(/verified in staging/);
    expect(block).toMatch(/staging gateway rotation/);
    expect(block).toMatch(/REFERENCE DATA ONLY|reference data/i);
    expect(block).not.toMatch(/launch teaser in private/);
  });
});
