'use strict';

/**
 * teamPackageAssembly.js — US-FW-081 / US-161 (Gate 3, R-CEO-2 re-run 5).
 *
 * Why this exists (scored 2026-12-06, 03:20 driver run): US-FW-079
 * decomposition fired live — Exec PM delegated to cro, cmo, and cco —
 * but the CMO leg timed out with no sub-result and nothing reported
 * that gap; the CRO and CCO replies landed as TOP-LEVEL channel
 * messages instead of in the prompt's thread (CCO's was schema
 * narration, not a draft); no milestones appeared in-thread; and the
 * final validated reply was only the grounding fallback line, because
 * no assembly from the sub-results existed. CRO's top-level reply was
 * then claimed by the poller as a new directive (self-trigger loop).
 *
 * The contract (pinned by engine/tests/team-package-assembly.test.js):
 *  - isUsableSubResult(subResult): a sub-result is usable only when
 *    it completed and carries substantive text — empty text,
 *    planned-action narration ("I will now…"), and schema narration
 *    ("I have loaded the schema for…") are not usable.
 *  - buildSubResultPost({ originChannel, originTs, subResult }):
 *    { channel, threadTs, text } for a specialist milestone, always
 *    threaded to the originating directive, or null when the
 *    sub-result is not usable (narration never posts as a milestone).
 *  - assembleTeamPackage({ deliverable, expectedSteps, subResults,
 *    receipts }): { text, complete, gaps, includedAgentIds } — one
 *    section per usable leg naming its agent, a receipts line naming
 *    the backing tools, and an explicit gap entry + gap line for
 *    every expected leg that failed, is missing, or produced only an
 *    unusable result. `complete` only with no gaps and >= 1 included
 *    leg. Unusable text never appears as package content.
 *  - shouldClaimAsDirective(message, { knownSubResultTs }): false
 *    for a crew-authored sub-result message (a crew agent id as
 *    author, or a ts recorded as a sub-result post); true for a
 *    human-authored directive.
 *
 * Sub-results arrive in two shapes and both are normalized here:
 * the test/story shape { agentId, role, status, text, receipts } and
 * the live relay shape { agentId, result: { completed, response,
 * ... } } produced by utils/delegation.js.
 */

const NARRATION_PATTERNS = [
  /\bi will now\b/i,
  /\bi will proceed to\b/i,
  /\bi'?m going to now\b/i,
  /\bi am now going to\b/i,
  /\bnext,? i will\b/i,
  /\bi have loaded the schema\b/i,
  /\bloaded the schema for\b/i,
  /\bschema for the \w+ tool\b/i,
  // US-FW-084 / US-164: the live re-run 8 phrasings — "loaded the full
  // argument schema for the tool X", "the schema requires …", and the
  // planned use of the loaded schema.
  /\bargument schema\b/i,
  /\bi have loaded\b[^.]*\bschema\b/i,
  /\bloaded the\b[^.]*\bschema for\b/i,
  /\bschema requires\b/i,
  /\bi will use\b[^.]*\bto post\b/i,
  // US-FW-086 / US-166: tool-search narration (re-run 10 CCO shape) —
  // reporting a tool search and its outcome, retrying the search, or
  // calling the schema loader is setup chatter, not work.
  /\bno tools matching\b/i,
  /\btry a different search term\b/i,
  /\bloadToolSchema\b/,
  /\bsearch(ing)? for (a )?tools?\b[^.]*\bsearch term\b/i,
];

// US-FW-086 / US-166: planned-action sentences — the speaker promises
// the deliverable in future tense instead of delivering it. Broader
// than the narration list: "I will draft…", "I'll draft and post…".
const PLANNED_ACTION_PATTERNS = [
  /\bi will now\b/i,
  /\bi will proceed to\b/i,
  /\bi'?m going to now\b/i,
  /\bi am now going to\b/i,
  /\bnext,? i will\b/i,
  /\bi will (draft|post|create|write|prepare|send|share|attach|build|make|compose|deliver|publish|upload)\b/i,
  /\bi'?ll (draft|post|create|write|prepare|send|share|attach|build|make|compose|deliver|publish|upload)\b/i,
];

// Closing filler carries no deliverable content, so it is not a
// substantive sentence for the plan-bookend rule (re-run 10 CMO text
// ends "I'll draft and post this message as the one-pager. Please let
// me know if there are any additional changes…").
const CLOSING_FILLER_PATTERNS = [
  /^please let me know\b/i,
  /^let me know if\b/i,
];

function stripHeader(text) {
  return String(text || '')
    .replace(/^\s*\[from:\s*[^\]]+?(?:\u2192|->)[^\]]+?\]\s*/i, '')
    .trim();
}

function normalizeSubResult(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const inner = sub.result && typeof sub.result === 'object' ? sub.result : null;
  const agentId = sub.agentId || (inner && inner.agentId) || null;
  let status = null;
  if (typeof sub.status === 'string') status = sub.status;
  else if (inner) {
    if (inner.completed === true) status = 'completed';
    else if (inner.completed === false || inner.ok === false) status = 'failed';
    else if (typeof inner.response === 'string' && inner.response.trim()) status = 'completed';
  }
  const rawText = typeof sub.text === 'string'
    ? sub.text
    : (inner && typeof inner.response === 'string' ? inner.response : '');
  // US-FW-101 / US-181: live agents return `toolResults`, not
  // `receipts` (agents/cro.js returns { completed, toolResults,
  // response, … } and the relay wraps that as the sub-result's inner
  // result). Map those entries into the normalized receipts — an
  // entry's success marker is result.ok === true (or a direct
  // ok/status on the entry) — the same dual-shape reading
  // utils/orchestrationEvidence.js performs. Without this, every
  // live leg's receipts normalize to empty and any receipt-based
  // rule is blind live.
  const mapToolResults = (list) => (Array.isArray(list) ? list : [])
    .filter((e) => e && typeof e === 'object' && typeof e.tool === 'string')
    .map((e) => ({
      tool: e.tool,
      // US-FW-104 / US-184: provenance marker — these receipts are
      // engine execution records, not leg self-reports, so assembly
      // may credit them (included legs only) in the receipts line.
      engineRecorded: true,
      ok: (e.result && typeof e.result === 'object' && e.result.ok === true) || e.ok === true,
      status: typeof e.status === 'string' ? e.status : null,
      // US-FW-103 / US-183: preserve the recorded path/args so the
      // artifact-claim rule can ask WHICH file a live fileWrite wrote.
      argsSummary: e.argsSummary || (e.result && e.result.argsSummary) || null,
      path: typeof e.path === 'string' ? e.path : (e.result && typeof e.result.path === 'string' ? e.result.path : null),
      artifacts: Array.isArray(e.artifacts) ? e.artifacts : (e.result && Array.isArray(e.result.artifacts) ? e.result.artifacts : null),
    }));
  const receipts = []
    .concat(Array.isArray(sub.receipts) ? sub.receipts : [])
    .concat(inner && Array.isArray(inner.receipts) ? inner.receipts : [])
    .concat(mapToolResults(sub.toolResults))
    .concat(mapToolResults(inner && inner.toolResults));
  const error = sub.error || (inner && (inner.error || inner.errorClass)) || null;
  // US-FW-089 / US-169: carry the leg's own task text and any read-back
  // artifact content through normalization, so the echo-write rule can
  // compare them at assembly time.
  const taskText = typeof sub.taskText === 'string'
    ? sub.taskText
    : (inner && typeof inner.taskText === 'string' ? inner.taskText : null);
  const artifactContent = typeof sub.artifactContent === 'string'
    ? sub.artifactContent
    : (inner && typeof inner.artifactContent === 'string' ? inner.artifactContent : null);
  // US-FW-090 / US-170: the leg's own written content, derived from its
  // successful fileWrite receipts in order — the LAST content-carrying
  // write is the delivered write. A receipt's written content is the
  // first string among argsSummary.content, the receipt's content, or
  // an artifact's excerpt/content. A redacted { bytes } summary is an
  // object, not a string, so it carries no content and is skipped.
  let writtenContent = null;
  for (const r of receipts) {
    if (!r || r.tool !== 'fileWrite') continue;
    if (!(r.ok === true || r.status === 'ok')) continue;
    let c = null;
    if (r.argsSummary && typeof r.argsSummary.content === 'string') c = r.argsSummary.content;
    else if (typeof r.content === 'string') c = r.content;
    else if (Array.isArray(r.artifacts)) {
      for (const a of r.artifacts) {
        if (a && typeof a.excerpt === 'string') { c = a.excerpt; break; }
        if (a && typeof a.content === 'string') { c = a.content; break; }
      }
    }
    if (typeof c === 'string') writtenContent = c;
  }
  if (writtenContent === null && typeof sub.writtenContent === 'string') writtenContent = sub.writtenContent;
  if (writtenContent === null && inner && typeof inner.writtenContent === 'string') writtenContent = inner.writtenContent;
  return { agentId, role: sub.role || (inner && inner.role) || null, status, text: stripHeader(rawText), receipts, error, taskText, artifactContent, writtenContent };
}

// US-FW-090 / US-170: the content a leg is judged on — its own
// write-time content in preference to the assembly-time read-back.
function judgedContent(n) {
  if (n.writtenContent && n.writtenContent.trim()) return n.writtenContent;
  if (n.artifactContent && n.artifactContent.trim()) return n.artifactContent;
  return null;
}

const SUBJECT_STOPWORDS = new Set(['this', 'that', 'with', 'from', 'your', 'yours', 'into', 'over', 'under', 'will', 'would', 'should', 'must', 'please']);

function subjectTerms(text) {
  const terms = new Set();
  for (const w of String(text || '').toLowerCase().match(/[a-z]+/g) || []) {
    if (w.length >= 4 && !SUBJECT_STOPWORDS.has(w)) terms.add(w);
  }
  return terms;
}

// US-FW-090 / US-170 draft relevance: a deliverable leg whose judged
// artifact content shares fewer than two distinct subject terms with
// its task is off-subject — a gap, not content. No judgement without
// judged artifact content.
function isOffSubjectDraft(n, taskText) {
  const content = judgedContent(n);
  if (!content) return false;
  const legTask = n.taskText && n.taskText.trim() ? n.taskText : taskText;
  if (!legTask || !legTask.trim()) return false;
  const contentWords = new Set(String(content).toLowerCase().match(/[a-z]+/g) || []);
  let overlap = 0;
  for (const t of subjectTerms(legTask)) if (contentWords.has(t)) overlap += 1;
  return overlap < 2;
}

// US-FW-089 / US-169 helpers.
function normalizeForCompare(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!\s]+$/g, '')
    .trim();
}

const PLACEHOLDER_DOMAINS = ['example.com', 'example.org', 'example.net'];

function extractSourceDomains(n) {
  const domains = new Set();
  const addFrom = (value) => {
    const s = String(value || '');
    const urlRe = /https?:\/\/([a-z0-9.-]+)/gi;
    let m;
    while ((m = urlRe.exec(s)) !== null) domains.add(m[1].toLowerCase().replace(/^www\./, ''));
    // Bare domain mentions (a cited source with no scheme).
    const bareRe = /\b([a-z0-9-]+\.(?:com|org|net|io|dev|ai))\b/gi;
    while ((m = bareRe.exec(s)) !== null) domains.add(m[1].toLowerCase().replace(/^www\./, ''));
  };
  for (const r of n.receipts || []) {
    if (r && (r.url || r.argsSummary)) addFrom(r.url || r.argsSummary);
  }
  // Receipt URLs are the fetched sources; only fall back to domains
  // cited in the leg's text when no receipt carries a source.
  if (!domains.size) addFrom(n.text);
  return [...domains];
}

function isEchoWrite(n, taskText) {
  // US-FW-090 / US-170: judged on the leg's own write-time content
  // when it exists; the assembly-time read-back is only the fallback.
  // US-FW-104 / US-184: content-free judgement is wider than exact
  // equality against the leg's own task — judged content that is
  // normalized-equal to, or normalized-contained in, EITHER the
  // leg's own task text OR the assembly task text merely restates
  // the order (re-run 21's drafting artifact restated the original
  // request verbatim while its leg task was a longer instruction).
  const content = judgedContent(n);
  if (!content) return false;
  const normalizedContent = normalizeForCompare(content);
  if (!normalizedContent) return false;
  const candidates = [];
  if (n.taskText && n.taskText.trim()) candidates.push(n.taskText);
  if (typeof taskText === 'string' && taskText.trim() && taskText !== n.taskText) candidates.push(taskText);
  if (!candidates.length) return false;
  return candidates.some((candidate) => {
    const normalizedCandidate = normalizeForCompare(candidate);
    return normalizedCandidate === normalizedContent || normalizedCandidate.includes(normalizedContent);
  });
}

function isOffTargetPlaceholder(n, taskText) {
  const domains = extractSourceDomains(n);
  if (!domains.length) return false;
  if (!domains.every((d) => PLACEHOLDER_DOMAINS.includes(d))) return false;
  const task = String(taskText || '').toLowerCase();
  // Rejected only when NO placeholder domain it used is mentioned by
  // the task itself (the task asking about example.com is on-target).
  return !domains.some((d) => task.includes(d));
}

// US-FW-091 / US-171: a framing sentence claims the accompanying
// prose is, or that the deliverable has been, delivered — it carries
// no substantive content of its own, so its subject words must not
// count toward the prose's relevance.
const FRAMING_SENTENCE_PATTERNS = [
  /^\s*here is\b[^.]*\b(draft|one-pager|deliverable|brief|write-up|writeup)\b/i,
  /^\s*here'?s\b[^.]*\b(draft|one-pager|deliverable|brief|write-up|writeup)\b/i,
  /^\s*this is\b[^.]*\b(draft|one-pager|deliverable)\b/i,
  /\b(draft|one-pager|deliverable|brief)\b[^.]*\bhas been (provided|written|prepared|delivered|completed)\b/i,
  /\bhas been (provided|written|prepared|delivered|completed)\b/i,
  /^\s*the\b[^.]*\b(draft|one-pager)\b[^.]*\b(is|was) (written|provided|prepared|ready|delivered|complete|completed)\b/i,
];

function isFramingSentence(sentence) {
  return FRAMING_SENTENCE_PATTERNS.some((re) => re.test(sentence));
}

// US-FW-091 / US-171 text-leg relevance: a leg with no judged artifact
// content is judged on its prose (framing sentences set aside)
// against its OWN task text. No judgement when the leg carries judged
// artifact content (US-169/US-170 govern), or no task text of its own.
function isOffSubjectTextLeg(n) {
  if (judgedContent(n)) return false;
  if (!n.taskText || !n.taskText.trim()) return false;
  const remaining = splitSentences(n.text).filter((s) => !isFramingSentence(s));
  if (!remaining.length) return true;
  const prose = remaining.join(' ');
  if (!prose.trim()) return true;
  const proseWords = new Set(prose.toLowerCase().match(/[a-z]+/g) || []);
  let overlap = 0;
  for (const t of subjectTerms(n.taskText)) if (proseWords.has(t)) overlap += 1;
  if (overlap < 2) return true;
  // US-FW-101 / US-181 concentrated relevance: whole-prose overlap
  // alone no longer suffices — scattered echo words (one subject
  // term per sentence, re-run 18's GitHub/Copilot leg) satisfy the
  // count above while the substance is another product. At least
  // one non-framing sentence must carry >= 2 distinct subject terms
  // of the leg's own task text.
  const terms = subjectTerms(n.taskText);
  const concentrated = remaining.some((sentence) => {
    const words = new Set(sentence.toLowerCase().match(/[a-z]+/g) || []);
    let count = 0;
    for (const t of terms) if (words.has(t)) count += 1;
    return count >= 2;
  });
  return !concentrated;
}

// US-FW-101 / US-181: a research leg's whole value claim is that it
// consulted sources, so it is usable only with at least one
// successful source-consulting receipt (the Gate 1 Fix 6 sourcing
// rule's tool family, applied here to sub-result usability rather
// than to the parent's reply). Research scope: agent cro, role
// research, or the leg's own task text directing research. Legs
// with judged artifact content are governed by US-169/US-170.
const SOURCE_TOOLS = ['webFetch', 'webSearch', 'urlCheck'];

function isResearchLeg(n) {
  if (n.agentId === 'cro') return true;
  if (typeof n.role === 'string' && n.role.toLowerCase() === 'research') return true;
  if (n.taskText && /\bresearch\b/i.test(n.taskText)) return true;
  return false;
}

function hasSourceReceipt(n) {
  return (n.receipts || []).some((r) => r
    && typeof r.tool === 'string'
    && (SOURCE_TOOLS.includes(r.tool) || /fetch|search/i.test(r.tool))
    && (r.ok === true || r.status === 'ok'));
}

function lacksResearchSourceEvidence(n) {
  if (judgedContent(n)) return false;
  if (!isResearchLeg(n)) return false;
  return !hasSourceReceipt(n);
}

// US-FW-103 / US-183: artifact-claim verification. A leg's prose may
// claim it wrote a file ("File written to disk at path '…'"). The
// US-FW-102 leg contract invites exactly that claim shape, so the
// assembly verifies it: a claim is backed ONLY by a successful
// fileWrite receipt naming that exact path, and — when the caller
// supplies an existence check — by the file actually existing.
// A claim names a PATH (contains a directory separator, the live
// re-run 20 shape 'slice2/team/one-pager-drafting.txt'); a bare
// filename mention is not a path claim under this story.
const ARTIFACT_CLAIM_PATTERNS = [
  /\bfile written to(?:\s+disk)?(?:\s+at\s+path)?\s*[:\-]?\s*['"`]([^\s'"`,;]+)['"`]?/gi,
  /\bwritten to(?:\s+disk)?(?:\s+at\s+path)?\s*[:\-]?\s*['"`]([^\s'"`,;]+)['"`]?/gi,
  /\bsaved to\s*[:\-]?\s*['"`]([^\s'"`,;]+)['"`]?/gi,
  /\bcreated the file\s*[:\-]?\s*['"`]([^\s'"`,;]+)['"`]?/gi,
  // US-FW-129 / US-209: the re-run 23 phrasings — "written the <work>
  // to the file <path>" and "written the <work> in the file <path>".
  /\bwritten\b[^.!?]*?\bto the file\s*[:\-]?\s*['"`]?([^\s'"`,;]+)['"`]?/gi,
  /\bwritten\b[^.!?]*?\bin the file\s*[:\-]?\s*['"`]?([^\s'"`,;]+)['"`]?/gi,
];

function extractArtifactClaims(text) {
  const found = [];
  for (const re of ARTIFACT_CLAIM_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      const p = String(m[1] || '').replace(/\.$/, '');
      if (!p.includes('/')) continue;
      found.push({ index: m.index, path: p });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const out = [];
  for (const f of found) if (!out.includes(f.path)) out.push(f.path);
  return out;
}

function receiptRecordedPath(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.argsSummary && typeof r.argsSummary === 'object') {
    if (typeof r.argsSummary.path === 'string') return r.argsSummary.path;
    if (typeof r.argsSummary.filePath === 'string') return r.argsSummary.filePath;
  }
  if (typeof r.argsSummary === 'string' && r.argsSummary.trim()) {
    return r.argsSummary.trim().split(/\s+/)[0].replace(/^['"`]|['"`]$/g, '');
  }
  if (typeof r.path === 'string') return r.path;
  if (typeof r.filePath === 'string') return r.filePath;
  if (Array.isArray(r.artifacts)) {
    for (const a of r.artifacts) {
      if (a && typeof a.path === 'string') return a.path;
    }
  }
  return null;
}

function hasUnbackedArtifactClaim(n, artifactExists) {
  const claims = extractArtifactClaims(n.text);
  if (!claims.length) return false;
  for (const claim of claims) {
    const backed = (n.receipts || []).some((r) => r
      && r.tool === 'fileWrite'
      && (r.ok === true || r.status === 'ok')
      && receiptRecordedPath(r) === claim);
    if (!backed) return true;
    if (typeof artifactExists === 'function' && !artifactExists(claim)) return true;
  }
  return false;
}

// US-FW-129 / US-209: claim-only judgement + judged-content
// narration judgement. A leg is claim-only when it carries at least
// one artifact claim and, after the claim sentences and framing
// sentences are set aside, no substantive sentence remains — its
// whole reply is "I wrote it to a file". Such a leg is usable only
// when the file's actual content is available at assembly as judged
// content (writtenContent preferred, then artifactContent) and that
// content itself reads as the deliverable. Diary-style meta
// narration about the act of writing is not the deliverable, in a
// file any more than in prose: first-person process narration
// counts toward the narration proportion of the CONTENT, and the
// plan-bookend rule applies to the content's substantive sentences.
const META_NARRATION_PATTERNS = [
  /\bi'?m writing this\b/i,
  /\bi am writing this\b/i,
  /\bwriting (this )?from my desk\b/i,
  /\bfrom my desk\b/i,
  /\bi woke up\b/i,
  /\bwhat i plan to do\b/i,
  /\bhere'?s what i plan\b/i,
  /\bi plan to do\b/i,
  /\bwriting and rewriting\b/i,
  /\bin my notebook\b/i,
  /\bin my head\b/i,
  /\bthe process is\b/i,
  /\bnarrating it\b/i,
  /\bhaving gone through the process\b/i,
];

function isClaimSentence(sentence) {
  return extractArtifactClaims(sentence).length > 0;
}

function isClaimOnlyLeg(n) {
  if (!extractArtifactClaims(n.text).length) return false;
  const remaining = splitSentences(n.text).filter(
    (s) => !isClaimSentence(s)
      && !isFramingSentence(s)
      && !CLOSING_FILLER_PATTERNS.some((re) => re.test(s)),
  );
  return remaining.length === 0;
}

function judgedContentIsNarration(content) {
  const sentences = splitSentences(content);
  if (!sentences.length) return false;
  const isContentNarration = (s) => NARRATION_PATTERNS.some((re) => re.test(s))
    || PLANNED_ACTION_PATTERNS.some((re) => re.test(s))
    || META_NARRATION_PATTERNS.some((re) => re.test(s));
  const narrationCount = sentences.filter(isContentNarration).length;
  if (narrationCount / sentences.length >= 0.5) return true;
  const substantive = sentences.filter(
    (s) => !CLOSING_FILLER_PATTERNS.some((re) => re.test(s)),
  );
  if (substantive.length >= 2) {
    const isPlanned = (s) => PLANNED_ACTION_PATTERNS.some((re) => re.test(s));
    if (isPlanned(substantive[0]) && isPlanned(substantive[substantive.length - 1])) return true;
  }
  return false;
}

// Returns true when this story's rules judge the leg unusable.
// No judgement (false) for legs with no artifact claim, and for
// claim-backed legs with substantive prose beyond the claim whose
// judged content is absent (the prose itself is the deliverable,
// governed by the existing prose rules).
function failsArtifactContentJudging(n) {
  if (!extractArtifactClaims(n.text).length) return false;
  const content = judgedContent(n);
  if (isClaimOnlyLeg(n)) {
    if (!content) return true;
    if (judgedContentIsNarration(content)) return true;
    if (isFramingOnlyArtifact(n)) return true;
    return false;
  }
  if (content && judgedContentIsNarration(content)) return true;
  return false;
}

// US-FW-103 / US-183: drafting-prose relevance fallback. A drafting
// leg's prose IS its deliverable, yet the older rules could miss it:
// isOffSubjectDraft judges only judged artifact content, and
// isOffSubjectTextLeg requires the leg's OWN task text, which the
// live relay shape does not record. So a drafting leg with no judged
// artifact content is subject-judged on its prose with US-FW-101
// concentrated relevance against its own task text, falling back to
// the assembly task text when the leg recorded none.
function isDraftingLeg(n) {
  if (n.agentId === 'cco') return true;
  if (typeof n.role === 'string' && /draft|content|writing/i.test(n.role)) return true;
  return false;
}

function isOffSubjectDraftingProse(n, taskText) {
  if (judgedContent(n)) return false;
  if (!isDraftingLeg(n)) return false;
  const effectiveTask = n.taskText && n.taskText.trim() ? n.taskText : taskText;
  if (!effectiveTask || !effectiveTask.trim()) return false;
  const remaining = splitSentences(n.text).filter((s) => !isFramingSentence(s));
  if (!remaining.length) return true;
  const prose = remaining.join(' ');
  if (!prose.trim()) return true;
  const terms = subjectTerms(effectiveTask);
  const proseWords = new Set(prose.toLowerCase().match(/[a-z]+/g) || []);
  let overlap = 0;
  for (const t of terms) if (proseWords.has(t)) overlap += 1;
  if (overlap < 2) return true;
  const concentrated = remaining.some((sentence) => {
    const words = new Set(sentence.toLowerCase().match(/[a-z]+/g) || []);
    let count = 0;
    for (const t of terms) if (words.has(t)) count += 1;
    return count >= 2;
  });
  return !concentrated;
}

// US-FW-093 / US-173: framing-only artifact content. A review-claim
// sentence asserts the artifact was reviewed or is ready for
// approval — like a framing sentence, it carries no substantive
// content of its own. Judged artifact content consisting ONLY of
// framing / review-claim sentences is not a deliverable: a claim
// that a draft exists and was reviewed is not a draft (re-run 16's
// CCO leg judged usable on the strength of its own claim).
const REVIEW_CLAIM_SENTENCE_PATTERNS = [
  /\b(?:has|have|had)\s+been\s+reviewed\b/i,
  /\bwas\s+reviewed\b/i,
  /\bbeen\s+reviewed\b/i,
  /\breviewed\s+and\b[^.]*\bready\b/i,
  /\bready\s+for\b[^.]*\bapproval\b/i,
  /\bready\s+for\s+review\b/i,
];

function isReviewClaimSentence(sentence) {
  return REVIEW_CLAIM_SENTENCE_PATTERNS.some((re) => re.test(sentence));
}

// US-FW-131 / US-211: descriptive-framing artifact content. A
// sentence is descriptive-framing when its subject is the artifact
// itself (the one-pager / draft / document / deliverable / brief,
// its tone, length, format or contents, or a sentence-initial "it"
// referring to the artifact) and it spec's what that artifact
// "should cover / include / address / be / …" — describing a draft
// is not a draft. Product-claim "should" sentences (subject = the
// reader, their data, their team, or the product) are NOT
// descriptive-framing.
const DESCRIPTIVE_VERBS = 'cover|include|address|be|contain|feature|highlight|present|provide|focus|describe|explain|outline|show|list|mention|note|emphasize|emphasise';
function isDescriptiveFramingSentence(sentence) {
  const s = String(sentence || '');
  const namedSubject = new RegExp(`\\b(?:the\\s+)?(?:one-pager|draft|document|deliverable|brief|write-?up|tone|length|format|contents?)\\s+should\\s+(?:also\\s+)?(?:${DESCRIPTIVE_VERBS})\\b`, 'i');
  if (namedSubject.test(s)) return true;
  const bareIt = new RegExp(`^\\s*it\\s+should\\s+(?:also\\s+)?(?:${DESCRIPTIVE_VERBS})\\b`, 'i');
  return bareIt.test(s);
}

function isRequestEchoSentence(sentence) {
  return /\boriginal request\b/i.test(sentence)
    || /\bworking from\b[^.]*\brequest\b/i.test(sentence)
    || /^\s*as requested\b/i.test(sentence);
}

// US-FW-133 / US-213: present-tense descriptive-framing sentences.
// The US-211 rule above requires modal "should cover/include/be"
// phrasing; re-run 27's drafting file describes the artifact in the
// present tense instead ("It's a high-level overview…", "It includes
// an executive summary…", "The draft will be reviewed…") — the same
// defect in a different tense. A sentence is present-tense
// descriptive-framing when its subject is the artifact itself (a
// named artifact subject, or a sentence-initial "it" in an
// artifact-describing leg) and it states what the artifact is,
// includes, or will undergo. Product descriptions are guarded by
// the proportion + remaining rules in isDescriptiveFramingArtifact:
// a genuine draft body leaves substantive sentences remaining.
function isPresentTenseDescriptiveSentence(sentence) {
  const s = String(sentence || '');
  if (/^\s*it(?:'s|\s+is)\b/i.test(s)) return true;
  if (/^\s*it\s+(?:includes|contains|features|highlights|provides|presents|offers|covers|has)\b/i.test(s)) return true;
  if (/^\s*(?:the\s+|this\s+)?(?:one-pager|draft|document|deliverable|brief|write-?up)\s+(?:is|includes|contains|features|highlights|provides|presents|offers|covers|has|will\s+be)\b/i.test(s)) return true;
  return false;
}

function isAnyDescriptiveFramingSentence(sentence) {
  return isDescriptiveFramingSentence(sentence) || isPresentTenseDescriptiveSentence(sentence);
}

function isDescriptiveFramingArtifact(n) {
  const content = judgedContent(n);
  if (!content) return false;
  const sentences = splitSentences(content);
  if (!sentences.length) return false;
  const descriptive = sentences.filter(isAnyDescriptiveFramingSentence);
  if (!descriptive.length || descriptive.length * 2 < sentences.length) return false;
  const remaining = sentences.filter((s) => !isFramingSentence(s)
    && !isReviewClaimSentence(s)
    && !isAnyDescriptiveFramingSentence(s)
    && !isRequestEchoSentence(s));
  return remaining.length === 0;
}

// US-FW-133 / US-213: tool-schema narration in a leg's returned
// TEXT. Process narration about the TOOL — attaching/presenting a
// tool's schema, describing the tool call as the next step, or
// announcing the tool call it will write as text — is not the leg's
// work product. The judgement fires when at least two sentences of
// the leg's text are tool-schema narration (re-run 27's CMO leg is
// three of four); a genuine leg that merely mentions a tool name
// inside one substantive sentence carries none of these patterns.
const TOOL_SCHEMA_NARRATION_PATTERNS = [
  /\battached the schema\b/i,
  /\bpresent(?:ing|ed)? the schema\b/i,
  /\bschema for the \w+ tool\b/i,
  /\byour next step should\b[^.]*\b(?:writing|write|tool|file)\b/i,
  /\bnext step should involve\b/i,
  /\bi will (?:then\s+)?write the \w+ call\b/i,
  /\bwrite the \w+ call directly\b/i,
  /\bwithout additional tool calls\b/i,
];

function isToolSchemaNarrationText(text) {
  const sentences = splitSentences(text);
  if (!sentences.length) return false;
  const hits = sentences.filter((s) => TOOL_SCHEMA_NARRATION_PATTERNS.some((re) => re.test(s)));
  return hits.length >= 2;
}

// US-FW-132 / US-212: diary-narration artifact content. Judged
// artifact content is diary narration when diary sentences —
// first-person scene-setting, recollection, first-person process
// narration about producing this artifact, abstract
// self-description of the draft, or feedback solicitation — make
// up at least half the content, no substantive draft-body
// sentence remains after diary / framing / review-claim /
// request-echo sentences are set aside, AND the content carries a
// review/approval claim or a self-referential attachment claim
// (the file claiming to attach itself). A diary entry about
// writing a draft is not a draft.
const DIARY_NARRATION_PATTERNS = [
  /\bi remember\b/i,
  /\bback in \w+ when\b/i,
  /\bwe first heard about\b/i,
  /\bbusy week\b/i,
  /\bi'?ve got a few drafts\b/i,
  /\bi'?ve (tried|also|attached|included|made sure)\b/i,
  /\bi'?m happy to have settled\b/i,
  /\bi'?m confident that this draft\b/i,
  /\bit was a bit of a challenge\b/i,
  /\blet'?s dive into the draft\b/i,
  /\bthe tone is\b/i,
  /\bnotes throughout the draft\b/i,
  /\bthese notes will be shared\b/i,
  /\blooking forward to your feedback\b/i,
  /^(please )?let me know if\b/i,
];

// US-FW-134 / US-214: letter-form diary extension — past-tense
// first-person work recount ("I was tasked with…", "I drafted /
// sketched / shared / incorporated / crafted / gathered / combined
// / reviewed / scheduled…"), couch/phone scene filler, and the
// recount's passive and reflective beats. A recount of having done
// the task is diary narration in the past tense, the same defect
// class as US-212's present-tense diary.
const RECOUNT_NARRATION_PATTERNS = [
  /\bi was tasked with\b/i,
  /\bi knew i had to\b/i,
  /\bhere'?s what happened\b/i,
  /\bfrom my couch\b/i,
  /^\s*from my \w+\.?$/i,
  /^\s*it'?s me\.?$/i,
  /^\s*yeah\.?$/i,
  /\bwas sent over\b/i,
  /\bi made sure\b/i,
  /\bi made a few\b/i,
  /\bi incorporated\b/i,
  /\bi was able to\b/i,
  /\bi am confident that\b/i,
  /\bwe had a\b/i,
  /\bwe discussed\b/i,
  /\bthe team provided\b/i,
  /\bthey provided\b/i,
  /\bthe (?:first|second|third) section (?:covered|focused|delved)\b/i,
  /\bthis part was\b/i,
  /\bthis experience taught me\b/i,
  /\bit also reinforced\b/i,
  /\bi'?m ready to\b/i,
  // First-person past-tense work verbs, with an optional adverb
  // and/or "then"/"also": "I quickly sketched…", "I then combined…",
  // "Next, I drafted…", "Moving on, I crafted…", "I also ensured…".
  /\bi (?:\w+ly )?(?:then |also )?(?:sketched|drafted|crafted|combined|reviewed|scheduled|gathered|structured|shared|wrote|created|prepared|outlined|revised|finalized|aligned|ensured|sent|provided)\b/i,
];

function isDiarySentence(sentence) {
  return META_NARRATION_PATTERNS.some((re) => re.test(sentence))
    || DIARY_NARRATION_PATTERNS.some((re) => re.test(sentence))
    || RECOUNT_NARRATION_PATTERNS.some((re) => re.test(sentence))
    || CLOSING_FILLER_PATTERNS.some((re) => re.test(sentence));
}

function isApprovalClaimSentence(sentence) {
  return isReviewClaimSentence(sentence)
    || /\bawaiting\b[^.]*\bapproval\b/i.test(sentence)
    || /\bpending\b[^.]*\bapproval\b/i.test(sentence)
    || /\bfor final approval\b/i.test(sentence);
}

// US-FW-134 / US-214: letter framing as a diary bookend — a
// salutation at the head, a letter closing, or a placeholder
// signature at the tail. A letter needs no approval claim to be a
// letter.
function hasLetterFraming(content) {
  const sentences = splitSentences(content);
  if (!sentences.length) return false;
  if (/^\s*dear\b/i.test(sentences[0])) return true;
  if (sentences.some((s) => /^\s*\[[^\]]+\]\s*$/.test(s))) return true;
  if (/\blooking forward to your feedback\b/i.test(content)) return true;
  if (/^\s*(sincerely|best regards|warm regards|regards|yours truly),?\s*$/im.test(content)) return true;
  return false;
}

function hasSelfReferentialAttachmentClaim(content, n) {
  const m = String(content || '').match(/\bi'?ve attached (?:the )?(?:draft|one-pager|document|file)\b[^.]*?\bas\s+['"`]?([^\s'"`,;]+)['"`]?/i);
  if (!m) return false;
  const named = m[1].replace(/[.!?]+$/, '');
  const basenames = (n.receipts || [])
    .map((r) => receiptRecordedPath(r))
    .filter(Boolean)
    .map((p) => p.split('/').pop());
  if (!basenames.length) return named.includes('.');
  return basenames.includes(named.split('/').pop()) || basenames.includes(named);
}

// US-FW-134 / US-214: a sentence that is itself letter framing —
// the salutation, a letter closing, or a placeholder signature —
// is framing, not draft body, so it is set aside with the diary
// sentences in the remaining check.
function isLetterFramingSentence(sentence) {
  const s = String(sentence || '');
  return /^\s*dear\b/i.test(s)
    || /^\s*\[[^\]]+\]\s*$/.test(s)
    || /\blooking forward to your feedback\b/i.test(s)
    || /^\s*(sincerely|best regards|warm regards|regards|yours truly),?\s*$/i.test(s);
}

function isDiaryNarrationArtifact(n) {
  const content = judgedContent(n);
  if (!content) return false;
  const sentences = splitSentences(content);
  if (!sentences.length) return false;
  const diary = sentences.filter(isDiarySentence);
  if (diary.length * 2 < sentences.length) return false;
  const remaining = sentences.filter((s) => !isDiarySentence(s)
    && !isFramingSentence(s)
    && !isApprovalClaimSentence(s)
    && !isLetterFramingSentence(s)
    && !isRequestEchoSentence(s));
  if (remaining.length !== 0) return false;
  return sentences.some(isApprovalClaimSentence)
    || hasSelfReferentialAttachmentClaim(content, n)
    || hasLetterFraming(content);
}

function isFramingOnlyArtifact(n) {
  const content = judgedContent(n);
  if (!content) return false;
  const sentences = splitSentences(content);
  if (!sentences.length) return false;
  const remaining = sentences.filter((s) => !isFramingSentence(s) && !isReviewClaimSentence(s));
  if (remaining.length === 0) return true;
  // US-FW-131 / US-211: descriptive-framing extension — descriptive
  // "should cover/include/be" sentences about the artifact itself,
  // at least half the content, with no substantive draft-body
  // sentence remaining, are framing-only in prose form.
  return isDescriptiveFramingArtifact(n);
}

// US-FW-105 / US-185: failure-narrative legs on invented inputs.
// A leg whose prose only recounts its own failed tool attempts on
// inputs that appear nowhere in the request or in the leg's own
// task is not content — it assembles as a gap. The rule judges ONLY
// when ALL hold: (a) no judged artifact content; (b) at least one
// recorded tool execution and none successful; (c) prose carrying
// failure language tied to a tool attempt; (d) at least one URL in
// the prose or in the failed receipts' recorded arguments that
// appears in neither the leg's own task text nor the assembly task
// text. Any missing condition = no judgement from this rule.
const FAILURE_LANGUAGE_PATTERNS = [
  /\bunable to (fetch|retrieve|access|load)\b/i,
  /\bcould not (fetch|retrieve|access|load)\b/i,
  /\bcould not be (loaded|retrieved|fetched|accessed)\b/i,
  /\b(fetch|retrieval|load|access)\b[^.]*\bfailed\b/i,
  /\bfailed\b[^.]*\b(fetch|retrieve|access|load)\b/i,
  /\bwas unable\b[^.]*\b(fetch|retrieve|access|load)\b/i,
];

function extractUrls(value) {
  const urls = [];
  const s = typeof value === 'string' ? value : (value && typeof value === 'object' ? JSON.stringify(value) : '');
  const re = /https?:\/\/[^\s'"`,;)]+/gi;
  let m;
  while ((m = re.exec(s)) !== null) urls.push(m[0].replace(/[.!?]+$/, ''));
  return urls;
}

function isFailureNarrativeOnInventedInputs(n, taskText) {
  if (judgedContent(n)) return false;
  const receipts = Array.isArray(n.receipts) ? n.receipts : [];
  if (!receipts.length) return false;
  const isSuccess = (r) => r && (r.ok === true || r.status === 'ok');
  if (receipts.some(isSuccess)) return false;
  const text = String(n.text || '');
  if (!FAILURE_LANGUAGE_PATTERNS.some((re) => re.test(text))) return false;
  const taskTexts = [];
  if (n.taskText && n.taskText.trim()) taskTexts.push(n.taskText);
  if (typeof taskText === 'string' && taskText.trim() && taskText !== n.taskText) taskTexts.push(taskText);
  if (!taskTexts.length) return false;
  const taskCorpus = taskTexts.join('\n').toLowerCase();
  const candidateUrls = extractUrls(text);
  for (const r of receipts) {
    if (!r || isSuccess(r)) continue;
    candidateUrls.push(...extractUrls(r.argsSummary));
    candidateUrls.push(...extractUrls(r.url));
  }
  return candidateUrls.some((u) => !taskCorpus.includes(u.toLowerCase()));
}

// US-FW-158: fabricated fetch failures. US-FW-105's rule above
// requires at least one recorded tool execution, so a leg that
// executed ZERO tools and invented a fetch failure was invisible
// to it — re-run 34's CMO leg claimed a page at a fabricated
// example.com URL "was not found", a fetch it never attempted of
// a URL nobody supplied (and "was not found" is not US-185
// language). A fetch-failure claim is fabricated when ALL hold:
// (a) no judged artifact content (artifact legs are judged on
// their content); (b) a sentence of the leg's text carries a
// fetch VERDICT (below) AND a URL; (c) that URL appears in
// neither the leg's own task text nor the assembly task text;
// (d) no recorded source-tool receipt names that URL — a leg
// that actually attempted the fetch (any outcome) is reporting,
// not inventing (the FC-d honest-failure guard). With no task
// text at all there is no corpus to prove absence, so the rule
// makes no judgement.
//
// The verdict line is deliberate, and it is the boundary with
// US-185: a leg narrating its OWN attempt ("I attempted to
// fetch … but the fetch failed") is US-185's shape, which its
// FN-f guard pins as no-judgement without execution records.
// A leg asserting an external verdict — the page "was not
// found", a 404, "no such page" — about a URL nobody supplied
// and it never fetched is stating a fact about the world it
// cannot know; that is the fabrication this rule judges.
const FETCH_FAILURE_CLAIM_PATTERNS = [
  /\bwas not found\b/i,
  /\bnot found\b/i,
  /\bcould not be found\b/i,
  /\bno such (page|site|host)\b/i,
  /\b404\b/,
];

function fabricatedFetchFailureFor(n, taskText) {
  if (judgedContent(n)) return null;
  const text = String(n.text || '');
  if (!text.trim()) return null;
  const taskTexts = [];
  if (n.taskText && n.taskText.trim()) taskTexts.push(n.taskText);
  if (typeof taskText === 'string' && taskText.trim() && taskText !== n.taskText) taskTexts.push(taskText);
  if (!taskTexts.length) return null;
  const corpus = taskTexts.join('\n').toLowerCase();
  const receipts = Array.isArray(n.receipts) ? n.receipts : [];
  for (const sentence of splitSentences(text)) {
    if (!FETCH_FAILURE_CLAIM_PATTERNS.some((re) => re.test(sentence))) continue;
    for (const url of extractUrls(sentence)) {
      if (corpus.includes(url.toLowerCase())) continue;
      const attempted = receipts.some((r) => {
        if (!r || !SOURCE_TOOLS.includes(r.tool)) return false;
        const seen = extractUrls(r.argsSummary).concat(extractUrls(r.url));
        return seen.some((u) => u.toLowerCase() === url.toLowerCase());
      });
      if (!attempted) return { url };
    }
  }
  return null;
}

function findFabricatedFetchFailure(subResult, { taskText } = {}) {
  const n = normalizeSubResult(subResult);
  if (!n) return null;
  if (n.status && n.status !== 'completed') return null;
  return fabricatedFetchFailureFor(n, taskText);
}

// US-FW-130 / US-210: leg-artifact completion judging. A leg's
// written artifact is judged at the moment the leg completes, claim
// or no claim: plan narration, framing-only content, subject-free
// content, or a research artifact with no source evidence behind it
// returns the leg as failed with the reason recorded, instead of
// banking it as completed for assembly to discover later.
const PLAN_LIST_INTENT_PATTERNS = [
  /\bi'?ll be \w+ing\b/i,
  /\bi will be \w+ing\b/i,
  /\bhere'?s what i'?ll be doing\b/i,
  /\bwhat i'?ll be doing\b/i,
  /\bi'?m going to\b/i,
];

const IMPERATIVE_PROCESS_VERBS = new Set([
  'review', 'identify', 'revise', 'finalize', 'draft', 'create', 'write',
  'prepare', 'check', 'gather', 'outline', 'research', 'compile', 'submit',
  'send', 'update', 'verify', 'collect', 'assemble', 'edit', 'polish',
]);

function isPlanListNarration(content) {
  const text = String(content || '');
  if (!PLAN_LIST_INTENT_PATTERNS.some((re) => re.test(text))) return false;
  let steps = 0;
  for (const line of text.split(/\n+/)) {
    const m = line.trim().match(/^\d+[.)]\s+([a-z]+)\b/i);
    if (m && IMPERATIVE_PROCESS_VERBS.has(m[1].toLowerCase())) steps += 1;
  }
  return steps >= 3;
}

// US-FW-158 (FC-b): recall-only research. A research leg's
// artifact that rests only on injected memory — re-run 34's CRO
// file, whose whole content was the Friday deadline and the
// user's favorite status color — is a distinct failure from a
// merely unsourced brief, and is named recall_only. The decidable
// line: no successful source receipt (the caller's check), and
// no substantive sentence of the content carries at least two
// DISTINCTIVE subject terms of the leg's task (the US-FW-134 /
// US-214 distinctive-term standard: generic deliverable words
// and instruction words do not prove substance). The re-run 24
// brief clears that line ("Pain points:" alone carries two
// distinctive terms) and keeps its artifact_no_source_evidence
// verdict; a task enumerating fewer than three distinctive terms
// of its own makes no recall judgement.
function isRecallOnlyResearch(n, taskText) {
  const content = judgedContent(n);
  if (!content) return false;
  const effectiveTask = (n.taskText && n.taskText.trim()) ? n.taskText : taskText;
  if (!effectiveTask || !effectiveTask.trim()) return false;
  const distinctive = [...subjectTerms(effectiveTask)]
    .filter((t) => !GENERIC_DELIVERABLE_TERMS.has(t) && !INSTRUCTION_TERMS.has(t));
  if (distinctive.length < 3) return false;
  const sentences = splitSentences(content)
    .filter((s) => !isFramingSentence(s) && !isReviewClaimSentence(s));
  if (!sentences.length) return false;
  return !sentences.some((sentence) => {
    const words = new Set(sentence.toLowerCase().match(/[a-z]+/g) || []);
    let count = 0;
    for (const t of distinctive) if (words.has(t)) count += 1;
    return count >= 2;
  });
}

// US-FW-159: instruction echo. An artifact whose substantive
// content is the leg's own instruction text copied back — re-run
// 35's CCO file, whose two sentences are the original directive
// and the leg's step sentence concatenated — is not a
// deliverable, however real its fileWrite receipt is. The prior
// echo rule (isEchoWrite, US-FW-089/090/104) compares the WHOLE
// content against the task texts by normalized containment; an
// artifact assembled from instruction sentences drawn from
// DIFFERENT parts of the built leg task is never a contiguous
// substring of either, so that rule cannot see it. This rule
// judges sentence by sentence: framing, review-claim, and
// claim-only sentences are set aside (other rules govern them),
// and if every remaining substantive sentence (four or more
// words) appears as a contiguous word run in the leg's own task
// text or the assembly task text, the artifact produced nothing.
// A genuine draft that quotes an instruction line still passes:
// its produced sentences are not in the corpus, so not every
// counted sentence echoes. No corpus (no task text anywhere) =
// no judgement.
function instructionEchoFor(n, taskText) {
  const content = judgedContent(n);
  if (!content) return null;
  const corpusTexts = [];
  if (n.taskText && n.taskText.trim()) corpusTexts.push(n.taskText);
  if (typeof taskText === 'string' && taskText.trim() && taskText !== n.taskText) corpusTexts.push(taskText);
  if (!corpusTexts.length) return null;
  const corpusWords = corpusTexts.join('\n').toLowerCase().match(/[a-z0-9]+/g) || [];
  if (!corpusWords.length) return null;
  const corpusRun = ` ${corpusWords.join(' ')} `;
  const counted = splitSentences(content)
    .filter((s) => !isFramingSentence(s) && !isReviewClaimSentence(s) && !isClaimOnlySentence214(s))
    .map((s) => ({ sentence: s, words: s.toLowerCase().match(/[a-z0-9]+/g) || [] }))
    .filter((e) => e.words.length >= 4);
  if (!counted.length) return null;
  const echoes = counted.filter((e) => corpusRun.includes(` ${e.words.join(' ')} `));
  if (echoes.length !== counted.length) return null;
  return { sentence: echoes[0].sentence };
}

function findInstructionEcho(subResult, { taskText } = {}) {
  const n = normalizeSubResult(subResult);
  if (!n) return null;
  if (n.status && n.status !== 'completed') return null;
  return instructionEchoFor(n, taskText);
}

function judgeLegArtifact(subResult, { taskText } = {}) {
  const n = normalizeSubResult(subResult);
  if (!n) return { complete: true, reason: null };
  if (n.status && n.status !== 'completed') return { complete: true, reason: null };
  const content = judgedContent(n);
  if (!content) return { complete: true, reason: null };
  if (judgedContentIsNarration(content) || isPlanListNarration(content)) {
    return { complete: false, reason: 'artifact_plan_narration' };
  }
  if (isFramingOnlyArtifact(n)) {
    return { complete: false, reason: 'artifact_framing_only' };
  }
  const echo = instructionEchoFor(n, taskText);
  if (echo) {
    return { complete: false, reason: 'instruction_echo', snippet: echo.sentence };
  }
  if (isDiaryNarrationArtifact(n)) {
    return { complete: false, reason: 'artifact_narration_diary' };
  }
  const effectiveTask = (n.taskText && n.taskText.trim()) ? n.taskText : taskText;
  if (effectiveTask && effectiveTask.trim() && isOffSubjectDraft(n, taskText)) {
    return { complete: false, reason: 'artifact_subject_free' };
  }
  if (isResearchLeg(n) && !hasSourceReceipt(n)) {
    if (isRecallOnlyResearch(n, effectiveTask)) {
      return { complete: false, reason: 'recall_only' };
    }
    return { complete: false, reason: 'artifact_no_source_evidence' };
  }
  return { complete: true, reason: null };
}

// US-FW-158: the single leg-completion judgement entry — the
// fabricated-fetch-failure rule (which judges legs with no
// artifact content, where judgeLegArtifact makes no judgement)
// first, then the artifact judging. The relay applies this at
// the moment a leg completes; applyLegJudgement records its
// verdict on the leg.
function judgeLegResult(subResult, { taskText } = {}) {
  const n = normalizeSubResult(subResult);
  if (!n) return { complete: true, reason: null };
  if (n.status && n.status !== 'completed') return { complete: true, reason: null };
  const fab = fabricatedFetchFailureFor(n, taskText);
  if (fab) return { complete: false, reason: 'fabricated_fetch_failure', url: fab.url };
  return judgeLegArtifact(n, { taskText });
}

function applyLegJudgement(subResult, { taskText } = {}) {
  if (!subResult || typeof subResult !== 'object') return subResult;
  const n = normalizeSubResult(subResult);
  if (!n || n.status === 'failed') return subResult;
  const judgement = judgeLegResult(subResult, { taskText });
  if (judgement.complete) return subResult;
  return { ...subResult, status: 'failed', error: judgement.reason };
}

// US-FW-134 / US-214: claim-only leg text. A leg's returned text
// is claim-only when every sentence is an artifact claim ("has
// been drafted and saved"), a file pointer ("Here is the file
// name: …", "It's attached to the file: …", "This is the file I
// wrote…"), or a review/feedback solicitation — no substantive
// sentence at all. US-209's isClaimOnlyLeg covers the path-claim
// shape; this covers the broader re-run 28 shapes, including
// claims that name no path ("saved to the file system").
const CLAIM_ONLY_SENTENCE_PATTERNS = [
  /\bhas been (drafted|saved|written|prepared|completed|provided|delivered)\b/i,
  /\bhave (drafted|saved|written|prepared|completed) (the|your|a|this)\b/i,
  /\bdrafted and saved\b/i,
  /\bsaved to the file system\b/i,
  /\battached to the file\b/i,
  /\bhere is the file name\b/i,
  /\bthis is the file i wrote\b/i,
  /\bi wrote\b[^.]*\b(sandbox|directory|file)\b/i,
  /^\s*please review\b/i,
  /\bprovide\b[^.]*\bfeedback\b/i,
  /\byour input is (crucial|vital|important|essential)\b/i,
];

function isClaimOnlySentence214(sentence) {
  return isClaimSentence(sentence)
    || isFramingSentence(sentence)
    || CLAIM_ONLY_SENTENCE_PATTERNS.some((re) => re.test(sentence))
    || CLOSING_FILLER_PATTERNS.some((re) => re.test(sentence));
}

function isClaimOnlyText214(n) {
  const sentences = splitSentences(n.text);
  if (!sentences.length) return false;
  return sentences.every(isClaimOnlySentence214);
}

// Generic deliverable vocabulary — the words that name the
// deliverable itself (launch one-pager, draft, document) — does
// not prove subject relevance: generic prose about a timeline
// shares exactly those words with the task and nothing else.
const GENERIC_DELIVERABLE_TERMS = new Set([
  'launch', 'pager', 'draft', 'drafting', 'document', 'deliverable',
  'timeline', 'review', 'feedback', 'friday', 'file', 'saved',
]);

// Instruction vocabulary — words that describe the assignment
// itself rather than its subject (produce the actual draft text,
// take it from idea to reviewed draft). They are not subject
// terms either.
const INSTRUCTION_TERMS = new Set([
  'take', 'idea', 'reviewed', 'produce', 'actual', 'text', 'plan',
  'make', 'using', 'include', 'including', 'ensure', 'give', 'want',
  'need', 'first', 'final', 'work', 'task', 'step', 'steps',
  'create', 'writing', 'write', 'prepare', 'deliver', 'complete',
  'provide', 'provided', 'following',
]);

function claimContentIsOnSubject(n, taskText) {
  const content = judgedContent(n);
  if (!content) return false;
  const effectiveTask = (n.taskText && n.taskText.trim()) ? n.taskText : taskText;
  if (!effectiveTask || !effectiveTask.trim()) return true;
  const distinctive = [...subjectTerms(effectiveTask)]
    .filter((t) => !GENERIC_DELIVERABLE_TERMS.has(t) && !INSTRUCTION_TERMS.has(t));
  // A short task that enumerates no subject of its own (it names
  // only the deliverable and the instruction) is judged by the
  // standard subject-overlap rule, as before US-214.
  if (distinctive.length < 3) return !isOffSubjectDraft(n, taskText);
  const contentWords = new Set(String(content).toLowerCase().match(/[a-z]+/g) || []);
  let overlap = 0;
  for (const t of distinctive) if (contentWords.has(t)) overlap += 1;
  return overlap >= 2;
}

// Returns true when a claim-only leg (US-214) must be judged
// unusable: no judged artifact content behind the claim (this
// case needs no task text — CL-d), or, when a task text is
// supplied, judged content that itself fails leg-completion
// judging or is not a real deliverable for the task. With no
// supplied task text and content present, the older WR-i
// contract governs: the task-scoped rules make no judgement.
function failsClaimOnlyJudging(n, taskText) {
  if (!isClaimOnlyText214(n)) return false;
  const content = judgedContent(n);
  if (!content) return true;
  if (typeof taskText !== 'string' || !taskText.trim()) return false;
  const judgement = judgeLegArtifact(n, { taskText });
  if (!judgement.complete) return true;
  return !claimContentIsOnSubject(n, taskText);
}

// US-FW-135 / US-215: inline-quoted content judging. A leg quotes
// its judged artifact content inline when at least one substantive
// sentence of that content appears verbatim (normalized) in the
// leg's returned text, and that sentence is not merely a claim,
// framing, or file-pointer sentence.
function inlineQuotedContentSentences(n) {
  const content = judgedContent(n);
  if (!content || !n.text) return [];
  const haystack = normalizeForCompare(n.text);
  return splitSentences(content).filter((s) => {
    if (isClaimOnlySentence214(s)) return false;
    const needle = normalizeForCompare(s);
    return needle.length >= 10 && haystack.includes(needle);
  });
}

function failsInlineQuotedContentJudging(n, taskText) {
  // Subject relevance is task-scoped (WR-i contract): with no
  // supplied task text this judgement makes no judgement.
  if (typeof taskText !== 'string' || !taskText.trim()) return false;
  if (!inlineQuotedContentSentences(n).length) return false;
  return !claimContentIsOnSubject(n, taskText);
}

// US-FW-136 / US-216: schema-narration leg text with no artifact.
// A leg that carries NO judged artifact content and whose text is,
// sentence by sentence, tool-schema narration (the US-213 family,
// extended to the re-run 30 phrasings "loaded the schema for the
// <tool> tool" and "I will use the <tool> tool to write"), planned
// action about producing the deliverable, or present-tense framing
// about the deliverable itself (its audience, single point,
// framing, or the message it "will be") — with no substantive
// deliverable-body sentence remaining — is narration about almost
// doing the work, not the work. The judgement is a property of the
// leg's own text and receipts: it needs no task text. A leg with
// judged artifact content is judged by the content rules, and a
// genuine text-only deliverable carries no schema narration, so
// neither is touched by this rule.
const SCHEMA_NARRATION_LEG_PATTERNS = [
  /\bloaded the schema for\b/i,
  /\bschema for the \w+ tool\b/i,
  /\bi have loaded\b[^.]*\bschema\b/i,
  /\bi will use\b[^.]*\btool to write\b/i,
  /\battached the schema\b/i,
  /\bpresent(?:ing|ed)? the schema\b/i,
];

const DELIVERABLE_FRAMING_PATTERNS = [
  /\baimed at\b/i,
  /\bsingle point of the\b/i,
  /\bframing of the\b/i,
  /\bthe message will be\b/i,
  /\bthis message will be attached\b/i,
  /\bwill use this to make informed decisions\b/i,
  /\bit will be (seen|used|regarded)\b/i,
  /\*\*\s*(audience|single point|framing)\s*:\s*\*\*/i,
  /(^|\n)\s*#{1,6}\s+[^\n]*(one-pager|message)/i,
  // The stated "single point" phrase repeated as the quoted
  // message, and artifact-requirement "It should …" sentences —
  // both describe what the deliverable must do, not its body.
  /\bclarity of the timeline and key milestones\b/i,
  /^\s*it should\b/i,
  // A heading or a bold section label alone is structure, not body.
  /^\s*(?:#{1,6}\s+.*|\*\*[^*]+:\*\*)\s*$/,
];

function isSchemaNarrationNoArtifactLeg(n) {
  if (judgedContent(n)) return false;
  const sentences = splitSentences(n.text);
  if (sentences.length < 2) return false;
  const isSchema = (s) => SCHEMA_NARRATION_LEG_PATTERNS.some((re) => re.test(s));
  if (!sentences.some(isSchema)) return false;
  const isNonSubstantive = (s) => isSchema(s)
    || NARRATION_PATTERNS.some((re) => re.test(s))
    || PLANNED_ACTION_PATTERNS.some((re) => re.test(s))
    || /\bi will use\b/i.test(s)
    || /\bnow,? i will\b/i.test(s)
    || isFramingSentence(s)
    || isAnyDescriptiveFramingSentence(s)
    || DELIVERABLE_FRAMING_PATTERNS.some((re) => re.test(s))
    || CLOSING_FILLER_PATTERNS.some((re) => re.test(s))
    || /\bplease review\b[^.]*\bfeedback\b/i.test(s)
    || /\bprovide your feedback\b/i.test(s);
  const remaining = sentences.filter((s) => !isNonSubstantive(s));
  return remaining.length === 0;
}

// US-FW-137 / US-217: planned-write framing leg with no artifact.
// A leg carrying NO judged artifact content and NO successful
// fileWrite receipt, whose text announces or imminently narrates
// writing its deliverable to a file ("I will now draft … and save
// it to the file …", "Now, I will write this message to the file
// … using the fileWrite tool") or asserts that write as done
// ("the name of the file I wrote"), and whose remaining body
// carries no substantive on-subject deliverable sentence, is a
// promised write wrapped around framing — not a deliverable.
// On-subject is judged per sentence against the leg's own task
// text (falling back to the supplied task text) using the US-214
// distinctive-subject standard: a sentence is substantive
// on-subject only when it carries at least two distinctive
// subject terms. That per-sentence check is what keeps genuine
// text-only deliverables usable (PW-e/PW-f guards): their bodies
// carry such sentences, and a trailing planned-action sentence
// that is not about a file write never triggers this rule at all.
// The judgement needs no supplied task text when the leg carries
// its own (PW-c).
const PLANNED_WRITE_PATTERNS = [
  /\bi will now\b[^.]*\b(save|write)\b[^.]*\bfile\b/i,
  /\bi will now (draft|create|compose|prepare)\b[^.]*\b(save|write)\b/i,
  /\bnow,? i will write\b[^.]*\bfile\b/i,
  /\bi will write\b[^.]*\bto the file\b/i,
  /\busing the `?filewrite`? tool\b/i,
  /\bsave it to the file\b/i,
];
const FALSE_WRITE_CLAIM_PATTERNS = [
  /\bname of the file i wrote\b/i,
  /\bthe file i wrote\b/i,
  /\bi am writing to you the name of the file\b/i,
];

function isPlannedWriteFramingNoArtifactLeg(n, taskText) {
  if (judgedContent(n)) return false;
  const hasWriteReceipt = (n.receipts || []).some((r) => r
    && r.tool === 'fileWrite'
    && (r.ok === true || r.status === 'ok' || r.status === 'success'));
  if (hasWriteReceipt) return false;
  const sentences = splitSentences(n.text);
  if (sentences.length < 2) return false;
  const isTrigger = (s) => PLANNED_WRITE_PATTERNS.some((re) => re.test(s))
    || FALSE_WRITE_CLAIM_PATTERNS.some((re) => re.test(s))
    || (PLANNED_ACTION_PATTERNS.some((re) => re.test(s)) && /\bfile\b/i.test(s));
  if (!sentences.some(isTrigger)) return false;
  const effectiveTask = (n.taskText && n.taskText.trim()) ? n.taskText : taskText;
  if (!effectiveTask || !effectiveTask.trim()) return false;
  const distinctive = [...subjectTerms(effectiveTask)]
    .filter((t) => !GENERIC_DELIVERABLE_TERMS.has(t) && !INSTRUCTION_TERMS.has(t));
  if (distinctive.length < 3) return false;
  const remaining = sentences.filter((s) => !isTrigger(s)
    && !isFramingSentence(s)
    && !/^\s*here is the message\b/i.test(s)
    && !/^\s*-+\s*$/.test(s));
  const hasSubstantiveOnSubject = remaining.some((sentence) => {
    const words = new Set(sentence.toLowerCase().match(/[a-z]+/g) || []);
    let count = 0;
    for (const t of distinctive) if (words.has(t)) count += 1;
    return count >= 2;
  });
  return !hasSubstantiveOnSubject;
}

function isNarration(text) {
  return NARRATION_PATTERNS.some((re) => re.test(text));
}

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// US-FW-082 / US-162: usability is judged per sentence by proportion.
// A result that is narration in half or more of its sentences is not
// usable even with a substantive opener (re-run 6 CRO shape); a mostly
// substantive result with a minor narration sentence remains usable.
function isUsableSubResult(subResult, { taskText, artifactExists } = {}) {
  const n = normalizeSubResult(subResult);
  if (!n) return false;
  if (n.status !== 'completed') return false;
  if (!n.text || !n.text.trim()) return false;
  // US-FW-103 / US-183: an artifact claim in the leg's own prose is
  // judged against the leg's own receipts (and the caller's
  // existence check when supplied) — it needs no task text.
  if (hasUnbackedArtifactClaim(n, artifactExists)) return false;
  // US-FW-129 / US-209: a claim-only leg needs judged artifact
  // content that itself reads as the deliverable, and a claim-backed
  // leg's judged content is judged with the narration discipline.
  // This rule needs no task text (AJ-i).
  if (failsArtifactContentJudging(n)) return false;
  // US-FW-134 / US-214: a claim-only leg text is usable only on
  // the strength of judged artifact content that is itself a
  // real deliverable. The missing-content case needs no task
  // text (CL-d).
  if (failsClaimOnlyJudging(n, taskText)) return false;
  // US-FW-135 / US-215: a leg quoting its judged content inline is
  // judged on that quoted content with the US-214 distinctive-
  // subject standard — quoting generic prose inline cannot
  // launder it into the package.
  if (failsInlineQuotedContentJudging(n, taskText)) return false;
  // US-FW-130 / US-210: the leg-completion judgement is wired into
  // usability, claim or no claim. Narration and framing reasons need
  // no task text and always apply; the subject and research-source
  // reasons are task-scoped, so — per the US-FW-090/US-170 WR-i
  // contract — they apply here only when a task text is supplied
  // (the standalone judgeLegArtifact uses the leg's own task text).
  const legJudgement = judgeLegArtifact(n, { taskText });
  if (!legJudgement.complete) {
    if (legJudgement.reason === 'artifact_plan_narration'
      || legJudgement.reason === 'artifact_framing_only'
      || legJudgement.reason === 'artifact_narration_diary') return false;
    // US-FW-158: recall_only is judged against the leg's own task
    // text inside judgeLegArtifact, so it is honored whenever a
    // task text stands behind the leg — its own, or the caller's.
    if (legJudgement.reason === 'recall_only'
      && ((typeof taskText === 'string' && taskText.trim())
        || (n.taskText && n.taskText.trim()))) return false;
    if (typeof taskText === 'string' && taskText.trim()) return false;
  }
  // US-FW-133 / US-213: tool-schema narration in the leg's own text
  // is not usable — it needs no task text and no judged artifact.
  if (isToolSchemaNarrationText(n.text)) return false;
  // US-FW-136 / US-216: schema narration plus framing about
  // producing the deliverable, with no judged artifact behind it
  // and no substantive body sentence remaining, is not usable —
  // it needs no task text (SN-c).
  if (isSchemaNarrationNoArtifactLeg(n)) return false;
  // US-FW-137 / US-217: a planned/imminent file write (or a false
  // claim that the write already happened) with no judged artifact
  // and no write receipt, wrapping a body with no substantive
  // on-subject sentence, is not usable — it needs no supplied task
  // text when the leg carries its own (PW-c).
  if (isPlannedWriteFramingNoArtifactLeg(n, taskText)) return false;
  // US-FW-105 / US-185: a failure narrative on invented inputs is
  // not usable content (it assembles as a gap). The rule carries
  // its own no-judgement guards, including no task text at all.
  if (isFailureNarrativeOnInventedInputs(n, taskText)) return false;
  // US-FW-158: a fabricated fetch failure — including the
  // zero-tool-execution invention US-185 cannot see — is not
  // usable content either. The rule carries its own guards
  // (a task corpus to prove absence; a recorded fetch attempt
  // for the claimed URL clears it).
  if (fabricatedFetchFailureFor(n, taskText)) return false;
  // US-FW-089 / US-169: task-scoped rules — only when a task text is
  // supplied. Without one they make no judgement (PC-k).
  if (typeof taskText === 'string' && taskText.trim()) {
    if (isEchoWrite(n, taskText)) return false;
    if (isOffTargetPlaceholder(n, taskText)) return false;
    if (isOffSubjectDraft(n, taskText)) return false;
    if (isOffSubjectTextLeg(n)) return false;
    if (isOffSubjectDraftingProse(n, taskText)) return false;
    if (lacksResearchSourceEvidence(n)) return false;
    if (isFramingOnlyArtifact(n)) return false;
  }
  const sentences = splitSentences(n.text);
  if (!sentences.length) return false;
  const narrationCount = sentences.filter((s) => isNarration(s)).length;
  if (narrationCount / sentences.length >= 0.5) return false;
  // US-FW-086 / US-166 plan-bookend rule: a leg whose first AND last
  // substantive sentences are planned-action narration is a plan for
  // the work, not the work — unusable regardless of the middle's
  // narration proportion. A leg delivering content at either end is
  // judged by the proportion rule alone.
  const substantive = sentences.filter(
    (s) => !CLOSING_FILLER_PATTERNS.some((re) => re.test(s)),
  );
  if (substantive.length >= 2) {
    const isPlanned = (s) => PLANNED_ACTION_PATTERNS.some((re) => re.test(s));
    if (isPlanned(substantive[0]) && isPlanned(substantive[substantive.length - 1])) return false;
  }
  return true;
}

function resolveFinalReply({ replyText, deliverable, expectedSteps, subResults, receipts, taskText, artifactExists } = {}) {
  const subs = Array.isArray(subResults) ? subResults : [];
  if (!subs.length) {
    return { text: replyText, usedPackage: false, complete: false, gaps: [], includedAgentIds: [] };
  }
  const normalizedSubs = subs.map(normalizeSubResult).filter(Boolean);
  if (!normalizedSubs.length) {
    return { text: replyText, usedPackage: false, complete: false, gaps: [], includedAgentIds: [] };
  }
  let expected = Array.isArray(expectedSteps) ? expectedSteps.filter((s) => s && s.agentId) : [];
  if (!expected.length) {
    expected = [];
    for (const s of normalizedSubs) {
      if (s.agentId && !expected.some((e) => e.agentId === s.agentId)) {
        expected.push({ agentId: s.agentId, role: s.role || null });
      }
    }
  }
  const pkg = assembleTeamPackage({
    deliverable: deliverable || 'team deliverable',
    expectedSteps: expected,
    subResults: normalizedSubs,
    receipts: Array.isArray(receipts) ? receipts : [],
    taskText,
    artifactExists,
  });
  return {
    text: pkg.text,
    usedPackage: true,
    complete: pkg.complete,
    gaps: pkg.gaps,
    includedAgentIds: pkg.includedAgentIds,
  };
}

function buildSubResultPost({ originChannel, originTs, subResult } = {}) {
  if (!originChannel || !originTs) return null;
  if (!isUsableSubResult(subResult)) return null;
  const n = normalizeSubResult(subResult);
  return { channel: originChannel, threadTs: originTs, text: n.text };
}

function okToolNames(receipts) {
  const names = [];
  for (const r of Array.isArray(receipts) ? receipts : []) {
    if (!r || typeof r.tool !== 'string') continue;
    // US-FW-084 / US-164: a receipt counts ONLY on affirmative success.
    // The engine ledger records { tool, status: 'ok'|'error' } with no
    // `ok` field, so an error receipt (ok === undefined) must NOT count.
    if (!(r.ok === true || r.status === 'ok')) continue;
    if (!names.includes(r.tool)) names.push(r.tool);
  }
  return names;
}

function assembleTeamPackage({ deliverable, expectedSteps, subResults, receipts, taskText, artifactExists } = {}) {
  const subs = (Array.isArray(subResults) ? subResults : [])
    .map(normalizeSubResult)
    .filter(Boolean);
  const expected = Array.isArray(expectedSteps) && expectedSteps.length
    ? expectedSteps.filter((s) => s && s.agentId)
    : subs.map((s) => ({ agentId: s.agentId, role: s.role }));

  const includedAgentIds = [];
  const includedSubs = [];
  const gaps = [];
  const sections = [];

  for (const step of expected) {
    const match = subs.find((s) => s.agentId === step.agentId);
    if (match && isUsableSubResult(match, { taskText, artifactExists })) {
      includedAgentIds.push(step.agentId);
      includedSubs.push(match);
      sections.push({ agentId: step.agentId, role: match.role || step.role || null, text: match.text });
    } else {
      let reason = 'missing';
      if (match && match.status === 'failed') reason = 'failed';
      else if (match) reason = 'unusable';
      gaps.push({ agentId: step.agentId, role: step.role || null, reason });
    }
  }

  // US-FW-089 / US-169: receipts a leg merely CARRIES about itself
  // (its self-reported `receipts` field) never contribute.
  // US-FW-104 / US-184: engine-recorded tool results are different —
  // they are execution records the engine produced while running
  // the leg, marked `engineRecorded` at normalization. The receipts
  // line is the caller-supplied run ledger PLUS the engine-recorded
  // successes of the INCLUDED legs only, ledger first, de-duplicated.
  const toolNames = okToolNames(Array.isArray(receipts) ? receipts : []);
  for (const sub of includedSubs) {
    for (const name of okToolNames((sub.receipts || []).filter((r) => r && r.engineRecorded === true))) {
      if (!toolNames.includes(name)) toolNames.push(name);
    }
  }

  const lines = [];
  lines.push(`Team package — ${deliverable || 'team deliverable'}:`);
  for (const s of sections) {
    lines.push('');
    lines.push(`[${s.agentId}${s.role ? ` — ${s.role}` : ''}]`);
    lines.push(s.text);
  }
  lines.push('');
  lines.push(toolNames.length
    ? `Receipts: ${toolNames.join(', ')}.`
    : 'Receipts: none recorded for the included sub-results.');
  for (const g of gaps) {
    lines.push(`Gap: ${g.agentId}${g.role ? ` (${g.role})` : ''} — this specialist leg ${g.reason === 'failed' ? 'failed' : g.reason === 'unusable' ? 'produced no usable result' : 'produced no result'}; it is reported as a gap, not filled in.`);
  }

  return {
    text: lines.join('\n'),
    complete: gaps.length === 0 && includedAgentIds.length > 0,
    gaps,
    includedAgentIds,
  };
}

function shouldClaimAsDirective(message, { knownSubResultTs } = {}) {
  if (!message || typeof message !== 'object') return true;
  if (message.authorAgentId) return false;
  if (message.isSubResult === true) return false;
  const known = knownSubResultTs instanceof Set
    ? knownSubResultTs
    : new Set(Array.isArray(knownSubResultTs) ? knownSubResultTs : []);
  if (message.ts && known.has(message.ts)) return false;
  return true;
}

module.exports = {
  buildSubResultPost,
  isUsableSubResult,
  assembleTeamPackage,
  resolveFinalReply,
  shouldClaimAsDirective,
  // Exported for the finalize/intake wiring's normalization reuse.
  normalizeSubResult,
  // US-FW-103 / US-183.
  extractArtifactClaims,
  // US-FW-130 / US-210.
  judgeLegArtifact,
  applyLegJudgement,
  // US-FW-158.
  judgeLegResult,
  findFabricatedFetchFailure,
  // US-FW-159.
  findInstructionEcho,
};
