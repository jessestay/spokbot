'use strict';
// utils/checkpointResumeGuard.js — US-165 / US-FW-085.
//
// A checkpoint history that ends with a finished assistant turn renders a
// chat prompt that already looks complete, so the local models answer with
// the end token — a deterministic empty response that no leg rotation can
// fix (the prompt cache makes a byte-identical resend the same generation
// problem). This guard shapes every resume before the model sees it:
// terminal checkpoints are never re-driven, and a non-terminal
// assistant-ending history gains one user-role continuation turn.

const TERMINAL_STATUSES = ['done', 'cancelled', 'permanently_dead'];

const CONTINUATION_TEXT = 'Continue the work from where you left off, using the recorded state above. Carry on with the next step of the task; if the work is already complete, give the final answer now.';

function messagesOf(checkpoint) {
  if (!checkpoint || typeof checkpoint !== 'object') return [];
  return Array.isArray(checkpoint.messages) ? checkpoint.messages : [];
}

function assessCheckpointResume(checkpoint) {
  if (checkpoint && typeof checkpoint === 'object' && TERMINAL_STATUSES.includes(checkpoint.status)) {
    return 'complete';
  }
  const messages = messagesOf(checkpoint);
  if (messages.length === 0) return 'ready';
  const last = messages[messages.length - 1];
  if (last && last.role === 'assistant') return 'needs-continuation';
  return 'ready';
}

// US-167 / US-FW-087: evidence assessment for terminal checkpoints. A
// terminal checkpoint recorded from an attempt that executed no successful
// tools carries no evidence of completed work; returning its recorded
// outcome on every retry deterministically repeats an empty result
// (R-CEO-2 re-run 11). Evidence = at least one stored tool result with
// result.ok === true (generateWithTools shape) or status === 'ok'
// (engine receipt shape). Failed-only, empty, missing, or malformed
// tool results are never evidence. Never mutates the checkpoint.
function hasCheckpointEvidence(checkpoint) {
  if (!checkpoint || typeof checkpoint !== 'object') return false;
  // US-176 / US-FW-096: a coordinating parent records the successful
  // sub-work it executed before generating as
  // orchestrationEvidenceCount (counted by
  // utils/orchestrationEvidence.js). A positive recorded count is
  // evidence on its own — the parent's work lives in its sub-runs'
  // checkpoints, not in its own toolResults (R-CEO-2 re-run 17).
  // Zero/missing/non-numeric keeps the US-167 assessment unchanged.
  if (Number.isFinite(checkpoint.orchestrationEvidenceCount) && checkpoint.orchestrationEvidenceCount > 0) return true;
  const results = checkpoint.toolResults;
  if (!Array.isArray(results)) return false;
  return results.some((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.result && typeof entry.result === 'object' && entry.result.ok === true) return true;
    if (entry.status === 'ok') return true;
    return false;
  });
}

function assessTerminalOutcome(checkpoint) {
  if (!checkpoint || typeof checkpoint !== 'object' || !TERMINAL_STATUSES.includes(checkpoint.status)) {
    return 'not-terminal';
  }
  const recorded = typeof checkpoint.response === 'string' ? checkpoint.response : '';
  if (!recorded.trim()) return 'no-outcome';
  return hasCheckpointEvidence(checkpoint) ? 'evidence-backed' : 'evidence-free';
}

// US-168 / US-FW-088: how a terminal checkpoint's re-execution must be
// shaped. US-167 established that an evidence-free terminal outcome is
// re-executed rather than returned; re-run 12 showed the resume itself
// defeating the re-execution when the recorded history is nothing but
// the failed attempt's own prose: the model reproduces its recorded
// completion narration (the execPM run returned its 879-char response
// verbatim on five consecutive re-executions) and executes no tools.
// A checkpoint's toolResults mirror the run's executed work, so an
// evidence-free checkpoint with NO recorded tool results holds no work
// to preserve — restarting from the run's original task context loses
// nothing verifiable. A checkpoint WITH recorded tool results
// (failed-only executions) holds real state a fresh attempt must see
// to correct course, so it keeps the US-167 resume shaping.
function planTerminalReExecution(checkpoint) {
  const outcome = assessTerminalOutcome(checkpoint);
  if (outcome === 'not-terminal') return 'not-terminal';
  if (outcome === 'no-outcome') return 'fail';
  if (outcome === 'evidence-backed') return 'return-outcome';
  const results = checkpoint && Array.isArray(checkpoint.toolResults) ? checkpoint.toolResults : [];
  return results.length === 0 ? 'restart-clean' : 'resume-history';
}

function prepareResumeMessages(checkpoint) {
  const assessment = assessCheckpointResume(checkpoint);
  if (assessment === 'complete') return null;
  const messages = messagesOf(checkpoint);
  const copy = JSON.parse(JSON.stringify(messages));
  if (assessment === 'needs-continuation') {
    copy.push({ role: 'user', content: CONTINUATION_TEXT });
  }
  return copy;
}

module.exports = { assessCheckpointResume, prepareResumeMessages, hasCheckpointEvidence, assessTerminalOutcome, planTerminalReExecution, CONTINUATION_TEXT, TERMINAL_STATUSES };
