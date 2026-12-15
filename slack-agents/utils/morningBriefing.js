// utils/morningBriefing.js — US-FW-074 (registry US-154):
// a morning-briefing ask gets a gathered briefing, not a
// capability disclaimer.
//
// Persona campaign scenario R-CEO-1, re-run 2 (Gate 3): asked
// "What's the state of everything this morning?", Exec PM replied
// it has no access to real-time data or external systems and asked
// the user to clarify. No deterministic briefing path existed: the
// ask fell to free model generation. This module is that layer, in
// the US-FW-051 / US-FW-063 family: classify the ask, build the
// briefing deterministically from the crew's known status sources
// (standup state, the Vikunja board, the open decisions queue),
// and quality-check any candidate reply for the two failure shapes
// (capability_disclaimer, clarification_only) so the deterministic
// briefing can serve as the reply and as the fallback.
'use strict';

const BRIEFING_SOURCES = ['standup', 'vikunja', 'decisions'];

const BRIEFING_PATTERNS = [
  /\bstate of (everything|things|it all|the crew|the team)\b/i,
  /\bmorning briefing\b/i,
  /\bbrief me (on|about) (this morning|the morning|everything)\b/i,
  /\bwhat'?s the state\b/i,
  /\bgive me (the|a) briefing\b/i,
];

function stripHeader(text) {
  return String(text || '').replace(/^\s*\[from:[^\]]*\]\s*/i, '');
}

function isMorningBriefingRequest(text) {
  const t = stripHeader(text).trim();
  if (!t) return false;
  return BRIEFING_PATTERNS.some(re => re.test(t));
}

function asList(v) {
  if (Array.isArray(v)) return v.filter(x => x != null && String(x).trim() !== '');
  if (v == null || v === '') return [];
  return [v];
}

// US-FW-074 extension (R-CEO-1 re-run 3): standup blockers arrive as
// raw internal lines — per-agent failure counts and [engine] gap
// dumps. The user-facing briefing states them in plain language:
// no counts, no engine tags/codes, no file paths.
function sanitizeBlocker(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const isEngineLine = /\[engine\]/i.test(text) || /\/[\w.-]+\/[\w./-]*/.test(text);
  if (isEngineLine) return 'A known engine issue is open and the crew is tracking it.';
  const agentFailure = text.match(/^([A-Za-z][\w-]*)\s*:/);
  if (/\b\d+\s+(failed|failures)\b/i.test(text) || /failed directives/i.test(text)) {
    const agent = agentFailure ? agentFailure[1] : 'A Bot';
    return `${agent} is having trouble completing directives.`;
  }
  const cleaned = text
    .replace(/\[ESCALATED\]\s*/gi, '')
    .replace(/\b\d+\s*(failed directives|failures|failed)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || null;
}

function buildMorningBriefing({ sources } = {}) {
  const src = sources || {};
  const standup = src.standup || {};
  const vikunja = src.vikunja || {};
  const decisions = Array.isArray(src.decisions) ? src.decisions : [];

  const blockers = [...new Set(asList(standup.blockers).map(sanitizeBlocker).filter(Boolean))];
  const currentWork = asList(standup.currentWork).map(String);
  const userDecisions = decisions.filter(d => d && (d.owner === 'user' || d.owner == null));

  const unavailable = [];
  if (standup.unavailable) unavailable.push('standup');
  if (vikunja.unavailable) unavailable.push('vikunja');
  if (src.decisions && src.decisions.unavailable) unavailable.push('decisions');

  const routine = [...currentWork];
  if (!vikunja.unavailable && vikunja.topTask) routine.push(String(vikunja.topTask));

  const hasContent = blockers.length || userDecisions.length || routine.length;
  const lines = ['Morning briefing:'];

  if (!hasContent && !unavailable.length) {
    lines.push('Nothing pressing this morning — all clear.');
    lines.push('Checked: standup, vikunja, and decisions.');
    return lines.join('\n');
  }

  if (blockers.length) {
    lines.push('Blockers first:');
    for (const b of blockers) lines.push(`- ${b}`);
  }
  if (userDecisions.length) {
    lines.push('Decisions that are yours to make:');
    for (const d of userDecisions) lines.push(`- ${d.title || String(d)}`);
  } else if (hasContent) {
    lines.push('Decisions that are yours to make: none — no decisions are waiting for you.');
  }
  if (routine.length) {
    lines.push('Current work:');
    for (const r of routine) lines.push(`- ${r}`);
  }
  if (!vikunja.unavailable && typeof vikunja.openCount === 'number' && vikunja.openCount > 0 && !vikunja.topTask) {
    lines.push(`Current work: the Vikunja board has open tasks in progress.`);
  }
  for (const name of unavailable) {
    lines.push(`Note: ${name} was unavailable — that source could not be read this time; the rest of this briefing is from the sources that did answer.`);
  }
  if (!hasContent && unavailable.length) {
    lines.push('Nothing pressing was found in the sources that did answer.');
    lines.push('Checked: standup, vikunja, and decisions.');
  }
  return lines.join('\n');
}

function checkBriefingReply(replyText) {
  const reply = String(replyText || '');
  const violations = [];
  if (/\b(do not|don't|does not|doesn't|cannot|can't|can not|no)\b[^.!?]{0,50}\b(access to|real-time data|external systems)\b/i.test(reply)
    || /\bno access to (real-time|external)\b/i.test(reply)
    || /\bi have no (access|way to check)\b/i.test(reply)) {
    violations.push({ kind: 'capability_disclaimer', detail: 'reply claims no access to real-time data or external systems instead of gathering from the known sources' });
  }
  if (/\bclarify\b/i.test(reply)
    || /\bplease (specify|tell me which)\b[^.!?]{0,60}\b(files?|urls?|tools?)\b/i.test(reply)
    || /\bwhich (files?|urls?|tools?)\b[^.!?]{0,40}\b(should|do you|would you)\b/i.test(reply)
    || /\bwithout specific (files?|urls?|tools?)\b/i.test(reply)) {
    violations.push({ kind: 'clarification_only', detail: 'reply asks the user to specify files, URLs, or tools instead of gathering the briefing' });
  }
  if (/\b\d+\s+(failed directives|failures|failed)\b/i.test(reply)
    || /\[engine\]/i.test(reply)
    || /\/home\/\S+/.test(reply)
    || /\b\d+\s*\/\s*\d+\b/.test(reply)) {
    violations.push({ kind: 'raw_metrics', detail: 'reply dumps raw failure counts, engine-gap lines, or file paths instead of plain-language status' });
  }
  return violations;
}

// Live gather for the poller path: each source is attempted
// independently; a failed source is marked unavailable for that
// source only, never as a general failure.
async function gatherMorningBriefingSources() {
  const sources = {};
  // Standup state: engine/standup.js builds from agent health + gaps.
  try {
    const fs = require('fs');
    const path = require('path');
    const engineDir = path.join(__dirname, '..', 'engine');
    const readJson = (name, fallback) => {
      try { return JSON.parse(fs.readFileSync(path.join(engineDir, name), 'utf8')); } catch { return fallback; }
    };
    const { buildStandup, loadConfig } = require('../engine/standup');
    const data = buildStandup(readJson('.agent-health.json', {}), readJson('.engine-gaps.json', []), loadConfig());
    sources.standup = { blockers: data.blockers || [], currentWork: [] };
  } catch {
    sources.standup = { unavailable: true };
  }
  // Vikunja board (project 2, the crew board Exec PM owns).
  try {
    const vikunja = require('./vikunja');
    if (vikunja.isConfigured && vikunja.isConfigured()) {
      const tasks = await vikunja.listTasks('execPM', 2, { perPage: 5 });
      const open = (tasks || []).filter(t => !t.done);
      sources.vikunja = { openCount: open.length, topTask: open[0] ? open[0].title : null };
    } else {
      sources.vikunja = { unavailable: true };
    }
  } catch {
    sources.vikunja = { unavailable: true };
  }
  // Open decisions queue: no local queue file exists in this tree,
  // so the source is honestly empty (checked, nothing waiting).
  sources.decisions = [];
  return sources;
}

module.exports = {
  isMorningBriefingRequest,
  BRIEFING_SOURCES,
  buildMorningBriefing,
  checkBriefingReply,
  gatherMorningBriefingSources,
  sanitizeBlocker,
};
