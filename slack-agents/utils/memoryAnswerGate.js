// utils/memoryAnswerGate.js — US-FW-056 (registry US-136):
// decision layer for text-only final answers. The #807 Phase 1
// quality gate (utils/anthropic.js generateWithTools) rejects a
// local-route final answer with zero executed tool work as
// no_result, because a bare local answer has nothing verifiable
// behind it. An answer drawn from memory records that were
// injected into the generation (US-FW-055) DOES have something
// behind it — provenance-carrying recalled facts — so it is
// allowed as a memory_answer. Everything else about the gate is
// unchanged: a local answer with neither tool work nor injected
// memory is still no_result.
'use strict';

function decideTextOnlyAnswer({ isLocalRoute, toolWorkCount, memoryRecordCount, hasOutputSchema, text, evidenceRequired, orchestrationWorkCount } = {}) {
  // Empty text is never an answer, whatever stands behind it.
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { allow: false, reason: 'empty' };
  }
  // A schema-typed run must produce its schema-valid deliverable;
  // a memory answer never substitutes for it.
  if (hasOutputSchema) {
    return { allow: false, reason: 'schema' };
  }
  const tools = Number.isFinite(toolWorkCount) ? toolWorkCount : 0;
  if (tools > 0) {
    return { allow: true, reason: 'tool_work' };
  }
  // US-176 / US-FW-096: a coordinating parent whose own generation
  // executed no tools may still finalize when the sub-work it
  // executed BEFORE generating succeeded — assembling verified
  // sub-work is the parent's deliverable. Checked before the
  // US-168 rejection below: that rejection exists for answers with
  // nothing behind them. A zero/missing/non-numeric count changes
  // no US-136/US-168 decision.
  const orch = Number.isFinite(orchestrationWorkCount) ? orchestrationWorkCount : 0;
  if (orch > 0) {
    return { allow: true, reason: 'orchestration_work' };
  }
  // US-168 / US-FW-088: an evidence-required (action) run may not
  // finalize on a text-only answer at all — executed tool work is
  // the only acceptable basis, on any route, however much memory
  // was injected. The memory-answer exception below was built for
  // recall questions; applied to action delegations it turned one
  // prose turn into a terminal evidence-free 'done' checkpoint
  // that poisoned every retry (R-CEO-2 re-run 12).
  if (evidenceRequired) {
    return { allow: false, reason: 'evidence_required' };
  }
  // The gate applies to local routes only, as today.
  if (!isLocalRoute) {
    return { allow: true, reason: 'not_local' };
  }
  // A missing or non-numeric memory count counts as zero records.
  const memory = Number.isFinite(memoryRecordCount) ? memoryRecordCount : 0;
  if (memory > 0) {
    return { allow: true, reason: 'memory_answer' };
  }
  return { allow: false, reason: 'no_result' };
}

module.exports = { decideTextOnlyAnswer };
