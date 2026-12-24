// utils/delegationHeader.js — agent-side delegation header acceptance.
//
// Gate 2 diagnosis (2026-11-28): the ROUTER is alias-aware but the
// AGENTS were not. DELEGATION_TARGETS (config.js) maps many spellings
// to each agent ('researcher' -> cro, 'coo' -> execPM, 'tech' -> cto,
// ...), and every intake path (engine scanner, fallback poller,
// in-process relay) resolves a directive through that table — the
// relay even preserves the original spelling in the message it hands
// to handleDelegation. But each agent's handleDelegation re-matched
// the header against ONE hard-coded literal name, so any directive
// addressed by an alias routed correctly and then returned false in
// 0.0s — an instant no_result that burned all 6 retry attempts on a
// deterministic failure (mini-soak re-run #6 Researcher/cro and
// #8 COO/execPM; #7's CTO -> Researcher sub-delegation died the
// same way inside the relay).
//
// This is the ONE agent-side parser: a header is accepted iff its
// target resolves — through the same DELEGATION_TARGETS table and
// the same normalization the router uses (lowercase, spaces and
// hyphens stripped) — to THIS agent. Agents must not grow their own
// header regexes again; router/agent drift is the defect class.
'use strict';

const { DELEGATION_TARGETS } = require('../config');

// Display names for wrapping a plain natural-language text in the
// synthetic header the natural intake execution path uses. Keys are
// agent IDs; every name here resolves back to its own agent through
// DELEGATION_TARGETS (that round-trip is what the US-155 tests pin).
const WRAP_DISPLAY_NAMES = {
  execPM: 'Exec PM',
  cmo: 'CMO',
  cco: 'CCO',
  cfo: 'CFO',
  cro: 'CRO',
  cto: 'CTO',
  cuxo: 'CUXO',
  jobcoach: 'Job Coach',
  lawyer: 'Lawyer',
  facebook: 'Facebook',
  hr: 'HR',
  worf: 'Worf',
};

// US-FW-075 (US-155): guarantee a text is in a form its target
// agent's delegation parser can accept. A plain natural-language
// text for a KNOWN agent is wrapped as "[from: Human → <agent>] …"
// with the original text verbatim as the request. A text that
// already carries ANY delegation header is returned unchanged —
// another Bot's directive is never rewritten. Unknown agent or
// empty text: returned unchanged, nothing invented. Idempotent.
function ensureDelegationHeader(text, agentId) {
  if (!text || typeof text !== 'string' || !text.trim()) return text;
  if (!agentId || !Object.values(DELEGATION_TARGETS).includes(agentId)) return text;
  if (/^\s*\[from:\s*.+?\s*(?:\u2192|->)\s*.+?\]/i.test(text)) return text;
  const name = WRAP_DISPLAY_NAMES[agentId] || agentId;
  return `[from: Human \u2192 ${name}] ${text}`;
}

function parseDelegationForAgent(messageText, agentId) {
  const m = String(messageText || '').match(/\[from:\s*(.+?)\s*(?:\u2192|->)\s*(.+?)\]\s*([\s\S]+)/i);
  if (!m) return null;
  const toName = m[2].trim().toLowerCase().replace(/[\s-]+/g, '');
  if (DELEGATION_TARGETS[toName] !== agentId) return null;
  const request = m[3].trim();
  if (!request) return null;
  return { from: m[1].trim(), to: m[2].trim(), request };
}

module.exports = { parseDelegationForAgent, ensureDelegationHeader };
