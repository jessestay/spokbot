/**
 * tool-budget over-budget fail-fast (US-FW-140 / US-218, Gate 3).
 *
 * Origin: R-CEO-2 re-run 32 (scored FAIL 2026-12-15 05:20). The
 * production diagnosis (2026-12-15 07:20, staging poller log for
 * the re-run 32 cycle) found the CMO and CCO legs never reached a
 * tool call: full payload ~176k tokens, shaping engaged, shaped
 * estimate still 6,440 (CMO) / 6,420 (CCO) vs the 5,000 budget —
 * fixed text + core definitions exceed the budget alone, and
 * createToolShaping returned that silently as a normal shaped
 * result. Both served smart routes then timed out at 300s each
 * per leg; neither leg wrote any artifact. The CRO leg (shaped
 * estimate 4,993, fits) completed in the same cycle.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until:
 *  - createToolShaping reports overBudget + fixedTokens, and
 *  - generateWithTools (utils/anthropic.js) refuses an
 *    over-budget turn before any model call, failing with
 *    errorClass 'payload_over_budget'.
 *
 * OB-a fixed text + core over budget → overBudget true,
 *      fixedTokens exposed and > budget - core allowance.
 * OB-b the caller contract: utils/anthropic.js refuses an
 *      over-budget shaping with payload_over_budget before the
 *      model call (source-level contract, same style as the
 *      story-lint contract checks — the live behaviour proof is
 *      the Gate 3 re-run after implementation).
 * OB-c guard: fixed text fits, full attachment over budget →
 *      overBudget false, estimate <= budget (no regression).
 * OB-d guard: full attachment fits → shaping returns null.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const {
  createToolShaping,
  estimateTokens,
  CORE_TOOLS,
} = require('../../utils/toolBudget');

const serialize = (subset) => JSON.stringify(subset);

function toolboxWith(n) {
  const tb = {};
  for (const name of CORE_TOOLS) {
    tb[name] = { description: `${name} tool`, argsSchema: { type: 'object', properties: { x: { type: 'string' } } } };
  }
  for (let i = 0; i < n; i++) {
    tb[`extraTool${i}`] = { description: `extra tool ${i} for searching and fetching things`, argsSchema: { type: 'object', properties: { q: { type: 'string' } } } };
  }
  return tb;
}

describe('US-218 over-budget shaping state', () => {
  test('OB-a fixed text alone over budget is reported overBudget with fixedTokens', () => {
    const budget = 5000;
    const systemText = 'S'.repeat(16000); // 4000 tok
    const userText = 'U'.repeat(12000); // 3000 tok → fixed 7000 > budget
    const shaping = createToolShaping(toolboxWith(40), {
      budgetTokens: budget, systemText, userText, serializeDefs: serialize,
    });
    expect(shaping).not.toBeNull();
    expect(shaping.estimate).toBeGreaterThan(budget);
    expect(shaping.overBudget).toBe(true);
    expect(shaping.fixedTokens).toBe(estimateTokens(systemText) + estimateTokens(userText));
  });

  test('OB-b generateWithTools refuses an over-budget turn with payload_over_budget', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../utils/anthropic.js'), 'utf8');
    expect(src).toContain('overBudget');
    expect(src).toContain('payload_over_budget');
  });

  test('OB-c guard: fixed text fits, attachment over budget → overBudget false, estimate within budget', () => {
    const budget = 5000;
    const shaping = createToolShaping(toolboxWith(400), {
      budgetTokens: budget, systemText: 'small system', userText: 'small user', serializeDefs: serialize,
    });
    expect(shaping).not.toBeNull();
    expect(shaping.overBudget).toBe(false);
    expect(shaping.estimate).toBeLessThanOrEqual(budget);
  });

  test('OB-d guard: full attachment fits → null (full mode unchanged)', () => {
    const shaping = createToolShaping(toolboxWith(1), {
      budgetTokens: 5000, systemText: 'small system', userText: 'small user', serializeDefs: serialize,
    });
    expect(shaping).toBeNull();
  });
});
