// utils/createTaskIntent.js — US-FW-076 (US-156): a create-from-idea
// task is never resolved as a locate-an-existing-file task.
//
// Persona campaign R-CEO-2 re-run (Gate 3, 2026-12-03): "Take the
// launch one-pager from idea to reviewed draft by Friday." was
// executed as a file search and closed with a "file not found,
// confirm the exact filename" reply. The prompt asked for a
// document to be CREATED from an idea; nothing named an existing
// file. This module is the deterministic guard:
//   classifyTaskIntent(text) -> 'create' | 'locate' | 'other'
//   checkCreateTaskReply(taskText, replyText) -> violations array
// A misread reply yields { type: 'create_task_misread_as_locate' }.
'use strict';

const CREATE_VERBS = /\b(create|write|draft|prepare|produce|build|compose|put together|develop|design)\b/i;
const DELIVERABLES = /\b(one-pager|one pager|draft|document|report|post|plan|brief|summary|proposal|announcement|page|deck|memo|outline|article|guide|checklist)\b/i;
const LOCATE_VERBS = /\b(find|locate|open|read|retrieve|look up|fetch)\b/i;

function classifyTaskIntent(text) {
  if (typeof text !== 'string' || !text.trim()) return 'other';
  const t = text.trim();
  // "Take X from idea to ..." is creation even without a plain verb.
  if (/\bfrom\s+idea\b/i.test(t) && DELIVERABLES.test(t)) return 'create';
  if (/\btake\b[^.\n]{0,80}\bto\b[^.\n]{0,40}\b(draft|reviewed|final|done|complete)\b/i.test(t) && DELIVERABLES.test(t)) return 'create';
  const hasCreate = CREATE_VERBS.test(t);
  const hasDeliverable = DELIVERABLES.test(t);
  if (hasCreate && hasDeliverable) return 'create';
  if (LOCATE_VERBS.test(t)) return 'locate';
  return 'other';
}

const NOT_FOUND = /\b(not found|could not find|couldn't find|cannot find|can't find|was not found|were not found|unable to (find|locate)|no such file|does not exist|did not find)\b/i;
const ASKS_FOR_LOCATION = /\b(confirm|provide|specify|share|tell me|give me)\b[^.\n]{0,60}\b(filename|file name|location|path|exact name)\b/i;
const ASKS_LOCATION_Q = /\b(could|can|would) you\b[^.\n]{0,60}\b(filename|file name|location|path)\b/i;

function checkCreateTaskReply(taskText, replyText) {
  if (typeof taskText !== 'string' || typeof replyText !== 'string') return [];
  if (!taskText.trim() || !replyText.trim()) return [];
  if (classifyTaskIntent(taskText) !== 'create') return [];
  if (!NOT_FOUND.test(replyText)) return [];
  if (!ASKS_FOR_LOCATION.test(replyText) && !ASKS_LOCATION_Q.test(replyText)) return [];
  return [{
    type: 'create_task_misread_as_locate',
    detail: 'reply to a create-from-idea task reports the deliverable file as not found and asks for its filename/location instead of creating it',
  }];
}

module.exports = { classifyTaskIntent, checkCreateTaskReply };
