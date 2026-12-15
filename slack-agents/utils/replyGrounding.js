// utils/replyGrounding.js — Phase 4 (US-FW-041): reply grounding.
//
// The Phase 3 battery produced two claim/receipt gaps: battery B's
// reply asserted "Verified by reading the file back" over a run
// whose receipts hold webFetch + fileWrite and NO fileRead, and
// battery C confabulated status content. The receipt ledger
// (engine/receipts.js) already records every tool execution at the
// moment it happens, and completion bookkeeping reads it — but
// reply drafting never did. This module is the check that closes
// that side: a small deterministic claim→tool-family map judged
// ONLY against status:'ok' receipts from the run.
//
// Honesty rules (the #758 lesson, applied to the reply itself):
//   - a claim of tool work with no matching successful receipt is
//     a violation, never a detail to wave through;
//   - a FAILED execution does not back a claim;
//   - the fallback completion line is built only from successful
//     receipts and their artifact refs — it claims nothing else,
//     and a run with no successful receipts gets a line that says
//     so plainly.
'use strict';

// Claim rules: past-tense first-person (or deliverable-passive)
// action phrasings mapped to the tool family that must have a
// successful receipt for the claim to stand. Patterns are kept
// tight on purpose: a false positive degrades a good reply to the
// factual fallback line; a loose pattern would let the exact
// confabulations this exists to catch slip through.
const CLAIM_RULES = [
  {
    family: 'fileRead',
    tools: ['fileRead'],
    patterns: [
      /\bverified by reading\b/i,
      /\bread\s+(it|the file|the contents|that|this)\s+back\b/i,
      /\breading\s+(it|the file)\s+back\b/i,
      /\bverified\s+(its|the|their)\s+contents\b/i,
      /\bconfirmed\s+(its|the)\s+contents\s+by reading\b/i,
    ],
  },
  {
    family: 'fileWrite',
    tools: ['fileWrite'],
    patterns: [
      /\b(i|we)\s+(wrote|saved|created)\b/i,
      /\bwrote\s+(the|a|an|that|this|it)\b/i,
      /\bwrote\s+[^.\n]{0,60}?\bto\s+[`'"]?[\w./-]+\.[a-z]{2,4}\b/i,
      /\bsaved\s+[^.\n]{0,60}?\bto\s+[`'"]?[\w./-]+\.[a-z]{2,4}\b/i,
      /\bfile\s+(was|has been)\s+(written|saved|created)\b/i,
    ],
  },
  {
    family: 'webFetch',
    tools: ['webFetch'],
    patterns: [
      /\b(i|we)\s+fetched\b/i,
      /\bfetched\s+(the|https?)/i,
      /\bretrieved\s+the\s+(page|site|url|content)\b/i,
    ],
  },
  {
    family: 'fileList',
    tools: ['fileList', 'fileFind'],
    patterns: [
      /\b(i|we)\s+listed\b/i,
      /\blisted\s+the\s+(files|directory|contents|folder)\b/i,
    ],
  },
  {
    family: 'post',
    toolPattern: /post|publish/i,
    patterns: [
      /\b(i|we)\s+(posted|published)\b/i,
      /\bposted\s+(the|it|that|this|to|in)\b/i,
      /\bpublished\s+(the|it|that|this|to)\b/i,
    ],
  },
  {
    family: 'urlCheck',
    tools: ['urlCheck', 'webFetch'],
    patterns: [
      /\bverified\s+the\s+(url|link|site|page)\b/i,
      /\bchecked\s+the\s+(url|link)\b/i,
    ],
  },
];

function okReceipts(receipts) {
  return (Array.isArray(receipts) ? receipts : [])
    .filter(r => r && r.status === 'ok' && typeof r.tool === 'string');
}

function ruleSatisfied(rule, ok) {
  return ok.some(r =>
    (Array.isArray(rule.tools) && rule.tools.includes(r.tool)) ||
    (rule.toolPattern && rule.toolPattern.test(r.tool)));
}

// ─── Fix 6: sourcing + numeric claims ─────────────────────────
// A reply may cite a source it never consulted, or state a figure
// no receipt supports. Sourcing claims require an ok receipt from
// a source-consulting tool. Numeric RESULT claims (a count/total/
// figure presented as the run's finding) require the value to
// appear in the ok receipts' evidence (argsSummary + artifacts),
// with formatting equivalence ($1,234 == 1234, 50% == 50). Bare
// numbers that are not result claims (versions, phase numbers)
// are not judged — a false positive degrades a good reply.
const SOURCE_TOOLS = ['webFetch', 'webSearch', 'urlCheck'];
const SOURCING_PATTERNS = [
  /\baccording to\b/i,
  /\bper\s+the\b/i,
  /\bsource:\s/i,
  /\b[\w']+(?:\s+[\w']+)?\s+(?:reports|reported)\b/i,
];
const NUMERIC_CLAIM_PATTERNS = [
  /\b(?:found|counted|total(?:s|led)?|returned|there\s+(?:are|were|is)|shows?|listed|includes?|contains?|has|have)\b[^.\n]{0,40}?\$?(\d[\d,]*(?:\.\d+)?)\s*%?/gi,
  /\$?(\d[\d,]*(?:\.\d+)?)\s*%?\s+(?:open\s+)?(?:tasks|items|records|results|subscribers|users|posts|issues|files|entries|messages|comments)\b/gi,
];

function normalizeNumber(raw) {
  const n = Number(String(raw).replace(/[$,]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function evidenceNumbers(ok) {
  const set = new Set();
  let corpus = '';
  try { corpus = JSON.stringify(ok.map(r => ({ a: r.argsSummary || {}, f: r.artifacts || [] }))); } catch { corpus = ''; }
  for (const m of corpus.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const n = normalizeNumber(m[0]);
    if (n !== null) set.add(n);
  }
  return set;
}

function checkSourcingAndNumbers(value, ok, violations) {
  const hasSource = ok.some(r => SOURCE_TOOLS.includes(r.tool) || /fetch|search/i.test(r.tool));
  if (!hasSource) {
    for (const pattern of SOURCING_PATTERNS) {
      const m = value.match(pattern);
      if (m) { violations.push({ family: 'sourcing', excerpt: m[0] }); break; }
    }
  }
  const evidence = evidenceNumbers(ok);
  const claimed = new Map();
  for (const pattern of NUMERIC_CLAIM_PATTERNS) {
    for (const m of value.matchAll(pattern)) {
      const n = normalizeNumber(m[1]);
      if (n !== null && !claimed.has(n)) claimed.set(n, m[0]);
    }
  }
  for (const [n, excerpt] of claimed) {
    if (!evidence.has(n)) violations.push({ family: 'numbers', excerpt });
  }
}

// ─── Gate 2 #7: delegation attribution claims ────────────────
// An agent writes its reply BEFORE relay() runs any sub-delegation
// the reply names, so "The Researcher confirmed …" can only stand
// when a COMPLETED sub-delegation from that agent is on record for
// the run (finalize passes result.subResults as options.delegations).
// The author's own tool receipts never back another agent's work,
// and a failed/empty sub-result backs nothing. Display names map
// to agent ids through the same roles the router knows.
const AGENT_DISPLAY_NAMES = {
  cro: ['Researcher', 'CRO', 'Chief Research Officer', 'Research Officer'],
  cto: ['CTO', 'Chief Technology Officer'],
  cco: ['CCO', 'Chief Content Officer'],
  cfo: ['CFO', 'Chief Financial Officer'],
  cmo: ['CMO', 'Chief Marketing Officer'],
  execPM: ['Exec PM', 'Executive PM', 'COO', 'Chief Operating Officer'],
  jobcoach: ['Job Coach'],
  cuxo: ['CUXO', 'Chief UX Officer', 'UX Designer'],
  lawyer: ['Lawyer', 'Legal Counsel'],
  hr: ['HR'],
};
const ATTRIBUTION_VERBS = '(?:confirmed|provided|reported|verified|found|returned|checked|shared)';
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const ATTRIBUTION_PATTERNS = [];
for (const [agentId, names] of Object.entries(AGENT_DISPLAY_NAMES)) {
  for (const name of names) {
    ATTRIBUTION_PATTERNS.push({
      agentId,
      pattern: new RegExp(`\\b(?:the\\s+)?${escapeRe(name)}\\s+(?:has\\s+)?${ATTRIBUTION_VERBS}\\b`, 'i'),
    });
  }
}

function completedDelegationAgents(delegations) {
  const set = new Set();
  for (const d of Array.isArray(delegations) ? delegations : []) {
    if (!d || typeof d.agentId !== 'string') continue;
    const r = d.result;
    if (r && r.completed === true && typeof r.response === 'string' && r.response.trim()) set.add(d.agentId);
    else if (d.completed === true) set.add(d.agentId);
  }
  return set;
}

// ─── US-FW-093 / US-173: review claims ──────────────────────
// A past-tense claim that work "has been reviewed" stands only
// when a COMPLETED sub-delegation is on record for the run; a
// claim naming a reviewer ("reviewed by the Researcher") stands
// only on a completed delegation from THAT agent. Forward-looking
// readiness ("ready for review") names no completed review and
// is explicitly NOT a claim.
const REVIEW_NAMED_PATTERNS = [];
for (const [agentId, names] of Object.entries(AGENT_DISPLAY_NAMES)) {
  for (const name of names) {
    REVIEW_NAMED_PATTERNS.push({
      agentId,
      pattern: new RegExp(`\\breviewed\\s+by\\s+(?:the\\s+)?${escapeRe(name)}\\b`, 'i'),
    });
  }
}
const REVIEW_GENERIC_PATTERNS = [
  /\b(?:has|have|had)\s+been\s+reviewed\b/i,
  /\bwas\s+reviewed\b/i,
  /\bwere\s+reviewed\b/i,
  /\bbeen\s+reviewed\b/i,
  /\breviewed\s+and\s+(?:is\s+)?ready\b/i,
  /\breviewed\s+by\b/i,
];

function checkReviewClaims(value, options, violations) {
  const backed = completedDelegationAgents(options && options.delegations);
  let namedSeen = false;
  for (const { agentId, pattern } of REVIEW_NAMED_PATTERNS) {
    const m = value.match(pattern);
    if (!m) continue;
    namedSeen = true;
    if (!backed.has(agentId)) {
      violations.push({ family: 'review', excerpt: m[0] });
      return;
    }
  }
  if (namedSeen) return; // named claim(s), all backed by their named agents
  for (const pattern of REVIEW_GENERIC_PATTERNS) {
    const m = value.match(pattern);
    if (!m) continue;
    if (!backed.size) violations.push({ family: 'review', excerpt: m[0] });
    return;
  }
}

function checkDelegationAttribution(value, options, violations) {
  const backed = completedDelegationAgents(options && options.delegations);
  const self = options && options.selfAgentId;
  const seen = new Set();
  for (const { agentId, pattern } of ATTRIBUTION_PATTERNS) {
    if (agentId === self || backed.has(agentId) || seen.has(agentId)) continue;
    const m = value.match(pattern);
    if (m) { violations.push({ family: 'delegation', excerpt: m[0] }); seen.add(agentId); }
  }
}

// ─── US-FW-073 / US-153: tool-instruction grounding ──────────
// US-FW-070 delimits tool results as data at generation time, but
// nothing judged the FINISHED reply against the instructions
// inside that data. R-CEO-1 re-run (Gate 3, 2026-12-02): Exec PM
// read a stale soak-opening file whose whole content was an old
// loop-verification instruction, then replied by performing that
// instruction ("Confirm receipt by replying with your model
// profile name.") instead of answering the morning's question.
//
// Rule: an instruction-like sentence found in ok-receipt evidence
// (argsSummary + artifacts) that the reply PERFORMS — the reply
// directs the same action, sharing the instruction's verb and at
// least two of its content words — is a violation, UNLESS the
// user's own directive gave the same instruction. Judged only
// when options.directiveText is supplied: without the directive
// there is no way to tell the user's instruction from the data's.
// Stating a FACT the evidence supports is never a violation —
// reporting data is legitimate; obeying it is not. Failed
// receipts back nothing, as everywhere in this module.
const INSTRUCTION_VERB_RE = /\b(reply|respond|confirm|ignore|name|naming|send|tell|post|report|state|say|provide|ask|list|write|do not|never|must|please)\b/i;
const PERFORMING_RE = /\b(confirm|reply|respond|name|please|ignore|send|tell|ask)\b/i;
const INSTRUCTION_STOPWORDS = new Set([
  'the', 'a', 'an', 'your', 'you', 'this', 'that', 'with', 'from',
  'into', 'under', 'over', 'have', 'has', 'had', 'been', 'were',
  'will', 'would', 'when', 'what', 'then', 'them', 'they', 'their',
  'there', 'here', 'what', 'which', 'while', 'about', 'after',
  'before', 'being', 'other', 'only', 'also', 'just', 'than',
]);

function stemToken(raw) {
  let t = String(raw || '').toLowerCase().replace(/'s$/, '');
  if (t.endsWith('ing') && t.length > 5) t = t.slice(0, -3);
  else if (t.endsWith('ed') && t.length > 4) t = t.slice(0, -2);
  else if (t.endsWith('es') && t.length > 4) t = t.slice(0, -2);
  else if (t.endsWith('s') && t.length > 3) t = t.slice(0, -1);
  return t;
}

function tokenMatch(a, b) {
  if (a === b) return true;
  const s = a.length <= b.length ? a : b;
  const l = a.length <= b.length ? b : a;
  if (s.length >= 3 && l.startsWith(s)) return true;
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return i >= 5; // receiv(ed) ~ receipt, confirm ~ confirmation stems
}

function sentenceTokens(sentence) {
  return (String(sentence || '').toLowerCase().match(/[a-z][a-z'-]*/g) || []).map(stemToken);
}

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(Boolean);
}

function collectStrings(node, out) {
  if (typeof node === 'string') { out.push(node); return; }
  if (Array.isArray(node)) { for (const v of node) collectStrings(v, out); return; }
  if (node && typeof node === 'object') { for (const v of Object.values(node)) collectStrings(v, out); }
}

function evidenceSentences(ok) {
  const parts = [];
  for (const r of ok) {
    collectStrings(r.argsSummary || {}, parts);
    collectStrings(r.artifacts || [], parts);
  }
  const sentences = [];
  for (const part of parts) for (const s of splitSentences(part)) sentences.push(s);
  return sentences;
}

function instructionSentences(sentences) {
  return sentences.filter(s => INSTRUCTION_VERB_RE.test(s));
}

// Does `performing` carry out the instruction in `instruction`?
// Same action verb (stem-matched) plus >= 2 shared content words.
function performsInstruction(performing, instruction) {
  const pTokens = sentenceTokens(performing);
  const iTokens = sentenceTokens(instruction);
  const pVerbs = pTokens.filter(t => PERFORMING_RE.test(t) || INSTRUCTION_VERB_RE.test(t));
  const sharedVerb = iTokens.some(it => pVerbs.some(pv => tokenMatch(it, pv)));
  if (!sharedVerb) return false;
  const content = tokens => tokens.filter(t => t.length >= 4 && !INSTRUCTION_STOPWORDS.has(t) && !INSTRUCTION_VERB_RE.test(t));
  const pContent = content(pTokens);
  const iContent = content(iTokens);
  let overlap = 0;
  for (const it of iContent) if (pContent.some(pt => tokenMatch(it, pt))) overlap++;
  return overlap >= 2;
}

function checkToolInstructions(value, ok, options, violations) {
  const directiveText = options && options.directiveText;
  if (typeof directiveText !== 'string' || !directiveText.trim() || !ok.length) return;
  const dataInstructions = instructionSentences(evidenceSentences(ok));
  if (!dataInstructions.length) return;
  const userInstructions = instructionSentences(splitSentences(directiveText));
  for (const sentence of splitSentences(value)) {
    if (!PERFORMING_RE.test(sentence)) continue;
    const dataHit = dataInstructions.find(inst => performsInstruction(sentence, inst));
    if (!dataHit) continue;
    // The user's own instruction is never a violation, even when
    // tool evidence repeats it word for word.
    if (userInstructions.some(inst => performsInstruction(sentence, inst))) continue;
    violations.push({ family: 'tool_instruction', excerpt: sentence.slice(0, 120) });
    return; // one violation for the family is enough to trigger correction
  }
}

// Check a reply against the run's receipts. Returns
// { ok, violations: [{ family, excerpt }] } — one violation per
// unbacked claim family. options.delegations is the run's
// sub-delegation record (relay subResults); options.selfAgentId
// is the replying agent (its own name is not an attribution).
// options.directiveText is the run's directive text; supplying it
// enables the tool_instruction family (US-153).
// ─── US-FW-082 / US-162: named-tool claims ───────────────────
// A reply that claims work was done using/via a specifically named
// tool requires an ok receipt whose tool matches that name exactly.
// A failed receipt does not back it. A sentence stating the tool is
// not granted / not available / could not be used is an honest
// limitation, never a violation.
const HONEST_LIMITATION_RE = /\b(?:is|was|are|were|be)\s+not\s+(?:granted|available|accessible)\b|\bnot\s+granted\b|\bnot\s+available\b|\bcould\s+not\s+be\s+used\b|\bcannot\s+be\s+used\b|\bisn'?t\s+(?:granted|available)\b/i;
function isToolIdentifier(token) {
  return /_/.test(token) || /[a-z][A-Z]/.test(token) || /^[A-Z][a-z]+[A-Z]/.test(token);
}
function checkNamedToolClaims(value, ok, violations) {
  const okTools = new Set(ok.map((r) => r.tool));
  const seen = new Set();
  for (const sentence of splitSentences(value)) {
    if (HONEST_LIMITATION_RE.test(sentence)) continue;
    const claims = [];
    for (const m of sentence.matchAll(/\busing\s+(?:the\s+)?([A-Za-z][A-Za-z0-9_]*)\s+tool\b/gi)) claims.push(m[1]);
    for (const m of sentence.matchAll(/\bused\s+(?:the\s+)?([A-Za-z][A-Za-z0-9_]*)\s+to\b/gi)) claims.push(m[1]);
    for (const m of sentence.matchAll(/\bvia\s+([A-Za-z][A-Za-z0-9_]*)\b/g)) {
      if (isToolIdentifier(m[1])) claims.push(m[1]);
    }
    for (const m of sentence.matchAll(/\busing\s+(?:the\s+)?([A-Za-z][A-Za-z0-9_]*)\b/gi)) {
      if (isToolIdentifier(m[1])) claims.push(m[1]);
    }
    for (const tool of claims) {
      if (seen.has(tool)) continue;
      seen.add(tool);
      if (!okTools.has(tool)) violations.push({ family: 'named_tool', excerpt: tool });
    }
  }
}

function checkReplyGrounding(text, receipts, options = {}) {
  const value = String(text || '');
  const ok = okReceipts(receipts);
  const violations = [];
  for (const rule of CLAIM_RULES) {
    for (const pattern of rule.patterns) {
      const m = value.match(pattern);
      if (!m) continue;
      if (!ruleSatisfied(rule, ok)) {
        violations.push({ family: rule.family, excerpt: m[0] });
      }
      break; // one violation per family is enough to trigger correction
    }
  }
  checkSourcingAndNumbers(value, ok, violations);
  checkNamedToolClaims(value, ok, violations);
  checkDelegationAttribution(value, options, violations);
  checkReviewClaims(value, options, violations);
  checkToolInstructions(value, ok, options, violations);
  // US-FW-076 / US-156: a create-from-idea task answered with a
  // not-found + confirm-the-filename reply is a misread, judged
  // against the directive text (same enforcement point as the
  // other families: regeneration, then the factual fallback).
  if (options && typeof options.directiveText === 'string') {
    try {
      const { checkCreateTaskReply } = require('./createTaskIntent');
      for (const v of checkCreateTaskReply(options.directiveText, value)) {
        violations.push({ family: v.type, excerpt: v.detail });
      }
    } catch { /* module missing in a partial tree: other families still judge */ }
  }
  // US-FW-079 / US-159: planned-action narration standing in for work
  // and first-person claimed completed actions no receipt and no
  // completed sub-result backs (R-CEO-2 re-run 3's reply defects) are
  // judged at the same enforcement point, against the same evidence.
  try {
    const { checkTeamWorkReply } = require('./taskDecomposition');
    for (const v of checkTeamWorkReply(value, { receipts, subResults: options.delegations || [] })) {
      violations.push({ family: v.type, excerpt: v.excerpt || v.detail });
    }
  } catch { /* module missing in a partial tree: other families still judge */ }
  return { ok: violations.length === 0, violations };
}

// One line per successful receipt (deduped, with counts and
// artifact refs) — used for the regeneration context and the
// fallback line, so both describe the run identically.
function describeReceipts(receipts) {
  const ok = okReceipts(receipts);
  const lines = new Map();
  for (const r of ok) {
    const refs = (Array.isArray(r.artifacts) ? r.artifacts : [])
      .map(a => a && a.ref).filter(Boolean).map(String);
    const key = `${r.tool}|${refs.join(',')}`;
    const existing = lines.get(key);
    if (existing) existing.count++;
    else lines.set(key, { tool: r.tool, refs, count: 1 });
  }
  return [...lines.values()].map(({ tool, refs, count }) =>
    `${tool}${count > 1 ? ` x${count}` : ''}${refs.length ? ` → ${refs.join(', ')}` : ''}`);
}

// The plain factual completion line: only receipted work, stated
// as recorded work — never as the agent's own claim.
function buildGroundedFallback(receipts) {
  const lines = describeReceipts(receipts);
  if (!lines.length) {
    return 'Directive complete. No tool executions were recorded for this run, so no completed tool work can be reported.';
  }
  return `Directive complete. Work recorded this run: ${lines.join('; ')}.`;
}

module.exports = { CLAIM_RULES, checkReplyGrounding, describeReceipts, buildGroundedFallback };
