// relationship-memory.test.js — US-FW-118 (registry US-198):
// Relationship memory: people and groups the crew knows,
// with provenance.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/relationshipMemory.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse
// operation keeps a page per person and per group, with
// facts consolidated alongside their provenance, corrections
// superseding earlier claims through an auditable chain, and
// forget instructions removing a fact and its copies.
// Spokbot's crew memory has no such contract.
//
// The contract pinned here (all pure / fake data; no network):
//  - the store is a plain object starting from {}; the module
//      manages it as personId -> that person's fact records
//  - recordFact(store, personId, fact, source) ->
//      { ok: true, fact } with the stored fact carrying a
//      module-assigned id, the fact's key and text, the
//      source verbatim, and status 'active'; a fact with no
//      source, or a source missing description or date, is
//      { ok: false, reason: 'missing_source' } and stores
//      nothing
//  - a new fact with the same key but different text marks
//      the older fact 'superseded' (supersededByFactId ->
//      newer) and carries supersedesFactId -> older; nothing
//      is silently overwritten
//  - explainFact(store, personId, factId) -> the fact with
//      its source and supersession pointers, or null
//  - applyForget(store, personId, matcher) -> removes every
//      matching fact of that person (active and superseded),
//      matcher a case-insensitive string against key/text or
//      a predicate; returns the number removed
'use strict';

const {
  recordFact,
  explainFact,
  applyForget,
} = require('../../utils/relationshipMemory');

const SOURCE = {
  description: 'The owner, in a direct message about the person',
  date: '2026-12-11',
};

function allFacts(store) {
  return Object.values(store).flatMap(person => person.facts || person);
}

describe('relationshipMemory — facts with provenance (US-198)', () => {
  test('RM-a a fact recorded with a source is stored active, with provenance and an id', () => {
    const store = {};
    const res = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    );
    expect(res.ok).toBe(true);
    expect(typeof res.fact.id).toBe('string');
    expect(res.fact.id.length).toBeGreaterThan(0);
    expect(res.fact.status).toBe('active');
    expect(res.fact.text).toBe('Works at the school district');
    expect(res.fact.source).toEqual(SOURCE);
  });

  test('RM-b a fact with no source is rejected and nothing is stored', () => {
    const store = {};
    const res = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works somewhere' },
      null,
    );
    expect(res).toEqual({ ok: false, reason: 'missing_source' });
    expect(allFacts(store)).toEqual([]);
  });

  test('RM-c a source missing its description or its date is rejected', () => {
    const store = {};
    const noDate = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works somewhere' },
      { description: 'The owner said so' },
    );
    expect(noDate.ok).toBe(false);
    const noDesc = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works somewhere' },
      { date: '2026-12-11' },
    );
    expect(noDesc.ok).toBe(false);
    expect(allFacts(store)).toEqual([]);
  });

  test('RM-d explainFact returns the fact with its source', () => {
    const store = {};
    const { fact } = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    );
    const explained = explainFact(store, 'person-1', fact.id);
    expect(explained.text).toBe('Works at the school district');
    expect(explained.source).toEqual(SOURCE);
  });

  test('RM-e explainFact on a fact that does not exist returns null', () => {
    const store = {};
    recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    );
    expect(explainFact(store, 'person-1', 'no-such-fact')).toBeNull();
    expect(explainFact(store, 'person-unknown', 'no-such-fact')).toBeNull();
  });

  test('RM-f a contradicting fact supersedes the older one, in both directions, without overwriting', () => {
    const store = {};
    const first = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    ).fact;
    const second = recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the hospital' },
      { description: 'The person, correcting the record in person', date: '2026-12-11' },
    ).fact;
    const oldExplained = explainFact(store, 'person-1', first.id);
    expect(oldExplained.status).toBe('superseded');
    expect(oldExplained.supersededByFactId).toBe(second.id);
    expect(oldExplained.text).toBe('Works at the school district');
    const newExplained = explainFact(store, 'person-1', second.id);
    expect(newExplained.status).toBe('active');
    expect(newExplained.supersedesFactId).toBe(first.id);
  });

  test('RM-g a forget instruction removes every matched copy, active and superseded, across the whole record', () => {
    const store = {};
    recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    );
    recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the hospital' },
      SOURCE,
    );
    recordFact(
      store,
      'person-1',
      { key: 'hobby', text: 'Plays trumpet' },
      SOURCE,
    );
    const removed = applyForget(store, 'person-1', 'employer');
    expect(removed).toBe(2);
    // The whole store is checked, not just one page of it:
    // no copy of a matched fact may survive anywhere.
    const survivors = allFacts(store).filter(f =>
      /employer/i.test(f.key) || /school district|hospital/i.test(f.text));
    expect(survivors).toEqual([]);
    expect(allFacts(store)).toHaveLength(1);
    expect(allFacts(store)[0].key).toBe('hobby');
  });

  test('RM-h forgetting for one person leaves other people untouched', () => {
    const store = {};
    recordFact(
      store,
      'person-1',
      { key: 'employer', text: 'Works at the school district' },
      SOURCE,
    );
    const other = recordFact(
      store,
      'person-2',
      { key: 'employer', text: 'Works at the school district office' },
      SOURCE,
    ).fact;
    const removed = applyForget(store, 'person-1', 'employer');
    expect(removed).toBe(1);
    const explained = explainFact(store, 'person-2', other.id);
    expect(explained).not.toBeNull();
    expect(explained.text).toBe('Works at the school district office');
  });

  test('RM-i a forgotten fact can no longer be explained', () => {
    const store = {};
    const { fact } = recordFact(
      store,
      'person-1',
      { key: 'allergy', text: 'Allergic to peanuts' },
      SOURCE,
    );
    applyForget(store, 'person-1', f => f.id === fact.id);
    expect(explainFact(store, 'person-1', fact.id)).toBeNull();
  });
});
