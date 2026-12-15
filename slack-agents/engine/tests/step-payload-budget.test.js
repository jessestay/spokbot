/**
 * step payload budget + empty-streak fail-fast (US-FW-080 / US-160, Gate 3).
 *
 * Origin: R-CEO-2 re-run 4 scored FAILS on execution (2026-12-05 23:20
 * driver run). Decomposition (US-FW-079) multiplied large-payload model
 * calls across cro/cmo/cco/execPM sub-runs; empty local-model responses
 * were answered only by session rotation and resending the same oversized
 * payload (115 rotations for the re-run 4 ts vs 5 for re-run 3), and the
 * directive dead-lettered FINAL at 6 attempts with no substantive reply.
 *
 * SPB-a over-budget payload compacts to budget, tools first, current
 *       instruction never dropped.
 * SPB-b within-budget payload returned unchanged, compacted=false.
 * SPB-c empties below MAX_EMPTY_STREAK -> 'rotate'.
 * SPB-d empties at MAX_EMPTY_STREAK -> 'fail_step'; buildStepFailure is
 *       structured and retryable=false.
 * SPB-e a reset streak (non-empty latest) -> 'rotate'.
 */
const budget = require('../../utils/stepPayloadBudget');

function bigPayload() {
  const history = [];
  for (let i = 0; i < 12; i++) {
    history.push({ role: 'user', content: 'older checkpoint context '.repeat(40) + i });
    history.push({ role: 'assistant', content: 'older step output '.repeat(40) + i });
  }
  return {
    messages: [
      { role: 'system', content: 'agent system prompt '.repeat(20) },
      ...history,
      { role: 'user', content: 'CURRENT INSTRUCTION: draft the one-pager now.' },
    ],
    tools: [
      { name: 'fileWrite', core: true, schema: { description: 'write a file '.repeat(10) } },
      { name: 'webFetch', core: false, schema: { description: 'fetch a page '.repeat(60) } },
      { name: 'vikunjaComment', core: false, schema: { description: 'comment '.repeat(60) } },
    ],
  };
}

test('SPB-a: over-budget payload compacts to budget, non-core schemas first, current instruction kept', () => {
  const payload = bigPayload();
  const budgetTokens = 400;
  expect(budget.estimateStepPayloadTokens(payload)).toBeGreaterThan(budgetTokens);
  const out = budget.compactStepPayload(payload, budgetTokens);
  expect(out.compacted).toBe(true);
  expect(out.droppedToolSchemas).toBeGreaterThan(0);
  expect(budget.estimateStepPayloadTokens(out.payload)).toBeLessThanOrEqual(budgetTokens);
  const texts = out.payload.messages.map((m) => m.content || '');
  expect(texts.some((t) => t.includes('CURRENT INSTRUCTION'))).toBe(true);
});

test('SPB-b: within-budget payload is returned unchanged', () => {
  const payload = { messages: [{ role: 'user', content: 'small task' }], tools: [] };
  const out = budget.compactStepPayload(payload, 10000);
  expect(out.compacted).toBe(false);
  expect(out.droppedToolSchemas).toBe(0);
  expect(out.truncatedMessages).toBe(0);
  expect(out.payload).toEqual(payload);
});

test('SPB-c: empties below the streak cap rotate', () => {
  expect(typeof budget.MAX_EMPTY_STREAK).toBe('number');
  expect(budget.MAX_EMPTY_STREAK).toBeGreaterThanOrEqual(2);
  expect(budget.MAX_EMPTY_STREAK).toBeLessThanOrEqual(5);
  expect(budget.emptyStreakDecision({ consecutiveEmpties: budget.MAX_EMPTY_STREAK - 1 })).toBe('rotate');
  expect(budget.emptyStreakDecision({ consecutiveEmpties: 0 })).toBe('rotate');
});

test('SPB-d: empties at the cap fail the step with a structured non-retryable failure', () => {
  expect(budget.emptyStreakDecision({ consecutiveEmpties: budget.MAX_EMPTY_STREAK })).toBe('fail_step');
  const failure = budget.buildStepFailure({ step: 3, consecutiveEmpties: budget.MAX_EMPTY_STREAK });
  expect(failure).toEqual(expect.objectContaining({
    ok: false, step: 3, reason: 'empty_response_streak', retryable: false,
  }));
});

test('SPB-e: a reset streak does not fail the step', () => {
  // After a non-empty response the caller passes the reset count (0 or 1
  // fresh empties); stale empties from before the success must not
  // manufacture a failure.
  expect(budget.emptyStreakDecision({ consecutiveEmpties: 1 })).toBe('rotate');
});
