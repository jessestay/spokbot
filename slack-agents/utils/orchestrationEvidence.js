'use strict';
// utils/orchestrationEvidence.js — US-FW-096 (registry US-176):
// one way to count the successful sub-work a coordinating parent
// executed before generating, shared by the generation gate
// (utils/memoryAnswerGate.js) and the terminal checkpoint
// assessment (utils/checkpointResumeGuard.js). A completed
// sub-result's successful tool executions are evidence; a
// sub-agent's prose alone is never evidence. Never mutates input.

function isCompletedSub(sub) {
  if (!sub || typeof sub !== 'object') return false;
  const result = sub.result && typeof sub.result === 'object' ? sub.result : null;
  if (result && result.completed === false) return false;
  if (sub.completed === false) return false;
  if (result && result.completed === true) return true;
  if (sub.completed === true) return true;
  return false;
}

function countEntries(list) {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.result && typeof entry.result === 'object' && entry.result.ok === true) { n++; continue; }
    if (entry.status === 'ok') { n++; }
  }
  return n;
}

function countSubResultEvidence(subResults) {
  if (!Array.isArray(subResults)) return 0;
  let total = 0;
  for (const sub of subResults) {
    if (!isCompletedSub(sub)) continue;
    const seen = new Set();
    const sources = [];
    const result = sub.result && typeof sub.result === 'object' ? sub.result : null;
    if (result) sources.push(result.toolResults, result.receipts);
    sources.push(sub.toolResults, sub.receipts);
    for (const list of sources) {
      if (Array.isArray(list) && !seen.has(list)) { seen.add(list); total += countEntries(list); }
    }
  }
  return total;
}

function hasSubResultEvidence(subResults) {
  return countSubResultEvidence(subResults) > 0;
}

module.exports = { countSubResultEvidence, hasSubResultEvidence };
