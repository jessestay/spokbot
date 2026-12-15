'use strict';

/**
 * stepPayloadBudget.js — US-FW-080 / US-160 (Gate 3, R-CEO-2 re-run 4).
 *
 * Why this exists (measured, 2026-12-05): decomposition (US-FW-079)
 * multiplied large-payload model calls across the cro/cmo/cco/execPM
 * sub-runs (150 poller-log lines and 115 session rotations for the
 * re-run 4 directive vs 8 lines and 5 rotations for the single-run
 * re-run 3). Every sub-run re-sent its system prompt, shaped tool
 * schemas, and checkpoint context; an empty local-model response was
 * answered only by rotating the session and resending the SAME
 * oversized payload, so the per-call empty probability compounded
 * across steps and no step ever failed fast enough for the parent
 * run to answer honestly. The directive dead-lettered FINAL at 6
 * lifetime attempts with no substantive reply. The gateway answers
 * small prompts fine (a ~9s "PONG" probe during re-run 4) — this is
 * a payload-size + empty-handling defect, not an outage.
 *
 * The contract:
 *  - estimateStepPayloadTokens(payload): deterministic estimate
 *    (ceil(chars/4), the same calibration utils/toolBudget.js uses)
 *    over a step payload's messages and tool schemas — budgets can
 *    be enforced without a tokenizer dependency.
 *  - compactStepPayload(payload, budgetTokens): returns
 *    { payload, compacted, droppedToolSchemas, truncatedMessages }.
 *    Non-core tool schemas are reduced to index entries FIRST, then
 *    the oldest history/checkpoint messages are dropped, then (only
 *    if still over) remaining history contents are truncated. The
 *    latest message — the current instruction — is NEVER dropped or
 *    truncated. A payload already within budget is returned
 *    unchanged with compacted:false. The input is never mutated.
 *  - emptyStreakDecision({ consecutiveEmpties }): 'rotate' below
 *    MAX_EMPTY_STREAK, 'fail_step' at or above it. A non-empty
 *    response resets the streak — the caller passes the CURRENT
 *    count, so stale empties never manufacture a failure.
 *  - buildStepFailure({ step, consecutiveEmpties }): the structured
 *    { ok:false, step, reason:'empty_response_streak',
 *    retryable:false } shape a parent run uses to finish honestly
 *    in the same attempt instead of requeueing the whole directive.
 */

const CHARS_PER_TOKEN = 4;
const MAX_EMPTY_STREAK = 3;
const DEFAULT_STEP_BUDGET_TOKENS = 5000;

function stepBudgetFromEnv() {
  const raw = process.env.MACF_STEP_PAYLOAD_BUDGET;
  if (raw === undefined || raw === '') return DEFAULT_STEP_BUDGET_TOKENS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0; // 0 / invalid disables compaction
  return Math.floor(n);
}

function textOf(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value) || ''; } catch (e) { return String(value); }
}

function estimateStepPayloadTokens(payload) {
  if (!payload || typeof payload !== 'object') return 0;
  let chars = 0;
  for (const m of Array.isArray(payload.messages) ? payload.messages : []) {
    if (!m) continue;
    chars += textOf(m.content).length;
    // Tool calls riding on a message count toward the wire payload too.
    if (m.tool_calls) chars += textOf(m.tool_calls).length;
  }
  for (const t of Array.isArray(payload.tools) ? payload.tools : []) {
    chars += textOf(t).length;
  }
  return Math.ceil(chars / CHARS_PER_TOKEN);
}

function toolName(tool) {
  if (!tool || typeof tool !== 'object') return '';
  if (typeof tool.name === 'string') return tool.name;
  if (tool.function && typeof tool.function.name === 'string') return tool.function.name;
  return '';
}

function isCoreTool(tool) {
  return !!(tool && tool.core === true);
}

function reduceToolToIndex(tool) {
  const name = toolName(tool) || 'tool';
  const indexSchema = { index: true, name, note: 'Full schema not attached this step (payload budget). Call the tool by name; arguments are validated against the real schema.' };
  if (tool.function && typeof tool.function === 'object') {
    return { ...tool, function: { ...tool.function, parameters: indexSchema } };
  }
  return { ...tool, schema: indexSchema };
}

function isIndexTool(tool) {
  const schema = tool && (tool.schema || (tool.function && tool.function.parameters));
  return !!(schema && schema.index === true);
}

function clonePayload(payload) {
  return JSON.parse(JSON.stringify(payload));
}

function compactStepPayload(payload, budgetTokens) {
  const budget = Number.isFinite(budgetTokens) && budgetTokens > 0 ? Math.floor(budgetTokens) : 0;
  if (!payload || typeof payload !== 'object' || !budget) {
    return { payload, compacted: false, droppedToolSchemas: 0, truncatedMessages: 0 };
  }
  if (estimateStepPayloadTokens(payload) <= budget) {
    return { payload, compacted: false, droppedToolSchemas: 0, truncatedMessages: 0 };
  }

  const out = clonePayload(payload);
  if (!Array.isArray(out.messages)) out.messages = [];
  if (!Array.isArray(out.tools)) out.tools = [];
  let droppedToolSchemas = 0;
  let truncatedMessages = 0;

  // Step 1: non-core tool schemas to index entries, before any
  // message is touched (the toolBudget shaping philosophy: no
  // capability is deleted, dispatch still validates against the
  // full registry).
  out.tools = out.tools.map((t) => {
    if (isCoreTool(t) || isIndexTool(t)) return t;
    droppedToolSchemas++;
    return reduceToolToIndex(t);
  });

  // Step 2: drop the oldest history/checkpoint messages. The first
  // message is kept when it is the system prompt, and the LAST
  // message — the current instruction — is never dropped.
  while (estimateStepPayloadTokens(out) > budget && out.messages.length > 1) {
    const firstDroppable = out.messages.length > 0 && out.messages[0] && out.messages[0].role === 'system' ? 1 : 0;
    if (firstDroppable >= out.messages.length - 1) break; // only system + current remain
    out.messages.splice(firstDroppable, 1);
    truncatedMessages++;
  }

  // Step 3 (only if still over): truncate the contents of the
  // remaining history messages, oldest first, never the current
  // instruction. The system prompt is truncated last.
  if (estimateStepPayloadTokens(out) > budget) {
    const order = out.messages
      .map((m, i) => i)
      .filter((i) => i !== out.messages.length - 1)
      .sort((a, b) => {
        const aSys = out.messages[a] && out.messages[a].role === 'system' ? 1 : 0;
        const bSys = out.messages[b] && out.messages[b].role === 'system' ? 1 : 0;
        return aSys - bSys || a - b;
      });
    for (const idx of order) {
      if (estimateStepPayloadTokens(out) <= budget) break;
      const m = out.messages[idx];
      if (!m || typeof m.content !== 'string' || m.content.length === 0) continue;
      const excessChars = (estimateStepPayloadTokens(out) - budget) * CHARS_PER_TOKEN;
      const keep = Math.max(0, m.content.length - excessChars);
      m.content = m.content.slice(0, keep);
      truncatedMessages++;
    }
  }

  return {
    payload: out,
    compacted: droppedToolSchemas > 0 || truncatedMessages > 0,
    droppedToolSchemas,
    truncatedMessages,
  };
}

function emptyStreakDecision({ consecutiveEmpties } = {}) {
  const n = Number.isFinite(consecutiveEmpties) ? Math.floor(consecutiveEmpties) : 0;
  return n >= MAX_EMPTY_STREAK ? 'fail_step' : 'rotate';
}

function buildStepFailure({ step, consecutiveEmpties } = {}) {
  return {
    ok: false,
    step,
    reason: 'empty_response_streak',
    retryable: false,
    consecutiveEmpties: Number.isFinite(consecutiveEmpties) ? Math.floor(consecutiveEmpties) : MAX_EMPTY_STREAK,
  };
}

module.exports = {
  MAX_EMPTY_STREAK,
  DEFAULT_STEP_BUDGET_TOKENS,
  stepBudgetFromEnv,
  estimateStepPayloadTokens,
  compactStepPayload,
  emptyStreakDecision,
  buildStepFailure,
};
