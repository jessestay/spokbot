// memory-answer-gate.test.js — US-FW-056 (registry US-136):
// a final text answer drawn from injected memory records is
// not rejected as no_result by the local-route quality gate.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/memoryAnswerGate.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: persona campaign rows #37/#38 teach/ask exercise
// (2026-11-29 23:20 – 2026-11-30 01:20 runs). The taught fact
// was recorded in the shared scope and US-FW-055 injects it
// into generation, but the ask directive dead-lettered FINAL
// (empty_response, 6 lifetime attempts): the #807 Phase 1
// quality gate in utils/anthropic.js rejects ANY local-route
// final answer with zero executed tool work as no_result,
// regardless of injected memory. A pure recall question has
// no tool work by design.
//
// The contract pinned here (all pure; no network):
//  - decideTextOnlyAnswer({ isLocalRoute, toolWorkCount,
//      memoryRecordCount, hasOutputSchema, text })
//      -> { allow, reason }
//  - local + memory records > 0 + non-empty text -> allow,
//    reason 'memory_answer'
//  - local + no tools + no memory -> reject, reason 'no_result'
//    (the #807 gate's protection is unchanged)
//  - tool work present -> allow, reason 'tool_work'
//  - non-local route -> allow, reason 'not_local'
//  - output schema present -> defer, reason 'schema'
//  - empty/whitespace text -> never allow, reason 'empty'
//  - missing/non-numeric memoryRecordCount counts as zero
'use strict';

const { decideTextOnlyAnswer } = require('../../utils/memoryAnswerGate');

describe('memoryAnswerGate — text-only answers backed by injected memory (US-136)', () => {
  test('MA-a local answer backed by injected memory records is allowed as a memory answer', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 1,
      hasOutputSchema: false, text: 'The user\'s favorite status color is teal.',
    });
    expect(d.allow).toBe(true);
    expect(d.reason).toBe('memory_answer');
  });

  test('MA-b local answer with no tool work and no memory is still rejected as no_result', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 0,
      hasOutputSchema: false, text: 'Here is a bare answer with nothing behind it.',
    });
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('no_result');
  });

  test('MA-c a run that executed tool work is allowed with reason tool_work', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 2, memoryRecordCount: 0,
      hasOutputSchema: false, text: 'Wrote the file and verified its contents.',
    });
    expect(d.allow).toBe(true);
    expect(d.reason).toBe('tool_work');
  });

  test('MA-d a non-local route is allowed with reason not_local', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: false, toolWorkCount: 0, memoryRecordCount: 0,
      hasOutputSchema: false, text: 'A cloud-route answer.',
    });
    expect(d.allow).toBe(true);
    expect(d.reason).toBe('not_local');
  });

  test('MA-e a run carrying an output schema defers to the schema path', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 3,
      hasOutputSchema: true, text: 'The user\'s favorite status color is teal.',
    });
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('schema');
  });

  test('MA-f empty text is never allowed, even with injected memory behind it', () => {
    for (const text of ['', '   ', '\n\t ']) {
      const d = decideTextOnlyAnswer({
        isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 2,
        hasOutputSchema: false, text,
      });
      expect(d.allow).toBe(false);
      expect(d.reason).toBe('empty');
    }
  });

  test('MA-g a missing memory record count counts as zero, not as backing', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 0,
      hasOutputSchema: false, text: 'An answer claiming memory it cannot show.',
    });
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('no_result');
  });

  test('MA-h a non-numeric memory record count counts as zero, not as backing', () => {
    const d = decideTextOnlyAnswer({
      isLocalRoute: true, toolWorkCount: 0, memoryRecordCount: 'many',
      hasOutputSchema: false, text: 'An answer claiming memory it cannot show.',
    });
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('no_result');
  });
});
