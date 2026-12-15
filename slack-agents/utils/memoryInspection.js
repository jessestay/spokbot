// utils/memoryInspection.js — US-FW-063 (registry US-143):
// a user-facing memory-inspection surface: ask a Bot what it
// remembers and see its dated work log.
//
// Persona campaign row #37 (per-Bot memory) stayed
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT because the memory
// stores were visible only to code and tests. The stores
// (utils/agentMemory.js), the shared scope (US-FW-054),
// injection (US-FW-055), teach recording, and the memory-answer
// gate (US-FW-056) are all proven — this module is the surface:
// classification of an inspection ask plus a deterministic,
// store-backed rendering. It reads via the store's listRecords
// (never recall, whose similarity ranking would silently drop
// facts from an inspection), so an inspection is complete:
// the inspected Bot's own scope plus the shared scope, and
// never another Bot's per-agent facts.
'use strict';

const { SHARED_AGENT_ID } = require('./sharedUserFacts');
const { DEFAULT_SUBJECT } = require('./memoryInjection');

const FACTS_PATTERNS = [
  /\bwhat do you remember\b/i,
  /\bwhat have you (learned|remembered|stored)\b/i,
  /\bremember about (me|my|the user)\b/i,
  /\bwhat (facts|things) do you (remember|know|have stored)\b/i,
  /\bshow me what you remember\b/i,
  /\bwhat do you know about (me|my preferences)\b/i,
  /\blist (your|the) (remembered )?facts\b/i,
];

const WORKLOG_PATTERNS = [
  /\bwork log\b/i,
  /\bwhat have you worked on\b/i,
  /\bwhat did you work on\b/i,
  /\bshow me your work\b/i,
  /\byour dated (work|activity)\b/i,
  /\bactivity log\b/i,
];

function stripHeader(text) {
  return String(text || '').replace(/^\s*\[from:[^\]]*\]\s*/i, '');
}

function classifyMemoryInspectionRequest(text) {
  const t = stripHeader(text).trim();
  if (!t) return null;
  const facts = FACTS_PATTERNS.some(re => re.test(t));
  const worklog = WORKLOG_PATTERNS.some(re => re.test(t));
  if (facts && worklog) return 'both';
  if (facts) return 'facts';
  if (worklog) return 'worklog';
  return null;
}

function validateArgs(store, agentId) {
  if (!store || typeof store.listRecords !== 'function') {
    throw new TypeError('memory inspection requires a memory store');
  }
  if (typeof agentId !== 'string' || agentId.length === 0) {
    throw new TypeError('agentId must be a non-empty string');
  }
}

function fmtDate(createdAt) {
  return new Date(createdAt).toISOString().slice(0, 10);
}

function markScope(record, scope) {
  return { ...record, scope };
}

async function buildMemoryInspection({ store, agentId, subject } = {}) {
  validateArgs(store, agentId);
  const subj = subject || DEFAULT_SUBJECT;
  const [own, shared] = await Promise.all([
    store.listRecords({ agentId, subject: subj }),
    store.listRecords({ agentId: SHARED_AGENT_ID, subject: subj }),
  ]);
  const records = [
    ...own.map(r => markScope(r, 'own')),
    ...shared.map(r => markScope(r, 'shared')),
  ];
  if (!records.length) {
    return { records: [], text: 'I remember nothing yet — no facts are stored for you.' };
  }
  const lines = records.map(r =>
    `- [${r.scope}] ${fmtDate(r.createdAt)} (source: ${r.source}) ${r.fact}`);
  return { records, text: `Here is what I remember:\n${lines.join('\n')}` };
}

async function buildWorkLog({ store, agentId, subject } = {}) {
  validateArgs(store, agentId);
  const subj = subject || DEFAULT_SUBJECT;
  const all = await store.listRecords({ agentId, subject: subj, includeSuperseded: true });
  const entries = [...all].sort((a, b) =>
    (b.createdAt - a.createdAt) || String(b.id).localeCompare(String(a.id)));
  if (!entries.length) {
    return { entries: [], text: 'No work log entries yet — no work has been recorded.' };
  }
  const lines = entries.map(e =>
    `- ${fmtDate(e.createdAt)} (source: ${e.source}) [${e.status}] ${e.fact}`);
  return { entries, text: `Here is my work log:\n${lines.join('\n')}` };
}

// Combined deterministic reply text for a classified inspection
// ask ('facts' | 'worklog' | 'both'), for the live poller path.
async function buildMemoryInspectionReply({ store, agentId, subject, kind } = {}) {
  if (kind === 'worklog') {
    return (await buildWorkLog({ store, agentId, subject })).text;
  }
  if (kind === 'both') {
    const [insp, log] = await Promise.all([
      buildMemoryInspection({ store, agentId, subject }),
      buildWorkLog({ store, agentId, subject }),
    ]);
    return `${insp.text}\n\n${log.text}`;
  }
  return (await buildMemoryInspection({ store, agentId, subject })).text;
}

module.exports = {
  classifyMemoryInspectionRequest,
  buildMemoryInspection,
  buildWorkLog,
  buildMemoryInspectionReply,
};
