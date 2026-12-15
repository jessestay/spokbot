'use strict';
// utils/decompositionLegContract.js — US-FW-102 (registry US-182):
// decomposition legs carry tool-backed steps, are evidence-classified
// on their own text, and never resume a gate-rejected checkpoint.
//
// Origin: Gate 3 persona scenario R-CEO-2, re-run 19 (2026-12-10) —
// the assembled package posted with all three specialist legs as
// gaps because every leg generation was rejected by the quality gate
// as no_result. Diagnosis (2026-12-10 23:20 driver run):
//  (A) leg tasks asked only for prose and named no tool step, while
//      the #807/US-168 gate rejects a local text-only answer with
//      zero successful tool work by construction;
//  (B) the evidence-required flag was inherited from the parent
//      directive's text ("launch" in the parent prompt), and every
//      leg task embeds that same quoted original request;
//  (C) gate-rejected legs resumed their own rejected checkpoint
//      conversation on every retry.
//
// This module is the contract those findings produced. All pure.

const TERMINAL_STATUSES = ['done', 'cancelled', 'permanently_dead'];

// The leg's own action words. Criterion 4 of US-FW-102 names post /
// publish / send / create / execute; launch is the parent's word in
// the R-CEO-2 prompt and a leg that itself orders a launch is an
// action leg, so it belongs here too. The classification difference
// from engine/directiveFinalize.requiresActionEvidence is not the
// word list — it is WHOSE words are classified (quoted segments,
// i.e. the embedded original request, are removed first).
const LEG_ACTION_RE = /\b(publish|send|launch|create|post|execute)\b/i;

function slugify(value, fallback) {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function artifactPathForLeg(step, deliverable) {
  const role = slugify(step && (step.role || step.agentId), 'leg');
  const slug = slugify(deliverable, 'deliverable');
  return `slice2/team/${slug}-${role}.txt`;
}

function buildLegTaskText(step, { deliverable } = {}) {
  const base = step && typeof step.task === 'string' ? step.task.trim() : '';
  const path = artifactPathForLeg(step, deliverable);
  const stepInstruction =
    `Then write your full output to the file ${path} using the fileWrite tool, ` +
    `and name that file in your reply. The file write is a required step of this leg, not an optional extra.`;
  return base ? `${base}\n\n${stepInstruction}` : stepInstruction;
}

function legHasToolBackedStep(text) {
  const value = String(text || '');
  if (!value) return false;
  if (/\bfileWrite\b/.test(value)) return true;
  const namesFile = /[\w./-]+\.[a-z]{2,4}\b/i.test(value);
  const instructsWrite = /\bwrite\b/i.test(value);
  return namesFile && instructsWrite;
}

function stripQuotedSegments(text) {
  return String(text || '')
    .replace(/"[^"]*"/g, ' ')
    .replace(/“[^”]*”/g, ' ')
    .replace(/'[^']*'/g, ' ');
}

function classifyLegEvidenceRequired(text) {
  return LEG_ACTION_RE.test(stripQuotedSegments(text));
}

function toolResultSucceeded(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.result && typeof entry.result === 'object' && entry.result.ok === true) return true;
  if (entry.status === 'ok') return true;
  if (entry.ok === true) return true;
  return false;
}

function assessLegCheckpointResume(checkpoint) {
  if (checkpoint && typeof checkpoint === 'object' && TERMINAL_STATUSES.includes(checkpoint.status)) {
    return 'complete';
  }
  if (!checkpoint || typeof checkpoint !== 'object') return 'resume';
  const messages = Array.isArray(checkpoint.messages) ? checkpoint.messages : [];
  if (messages.length === 0) return 'resume';
  const last = messages[messages.length - 1];
  const results = Array.isArray(checkpoint.toolResults) ? checkpoint.toolResults : [];
  const banked = results.some(toolResultSucceeded);
  if (last && last.role === 'assistant' && !banked) return 'restart-fresh';
  return 'resume';
}

module.exports = {
  artifactPathForLeg,
  buildLegTaskText,
  legHasToolBackedStep,
  classifyLegEvidenceRequired,
  assessLegCheckpointResume,
  TERMINAL_STATUSES,
};
