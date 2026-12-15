// utils/subDelegation.js — US-FW-052 (registry US-132): an explicitly
// ordered sub-delegation actually executes before the reply is written.
//
// Root cause (Gate 2 #7, confirmed 2026-11-29): the only delegation
// mechanism was utils/delegation.js relay(), which scans the agent's
// GENERATED reply for [from: X → Y] headers — and every agent calls
// it only after generating its reply. Nothing translated a
// directive's own explicit delegation instruction ("Delegate a
// sub-check to the Researcher: ask them to confirm …") into a relay
// call before generation, so a model that did the work itself never
// triggered a handoff at all, then credited the other Bot in prose.
// The Nov 28 reply-grounding fix made replies SAFE when that
// happens; this module makes the handoff itself happen.
//
// Contract (pinned by engine/tests/sub-delegation-execution.test.js):
//  - extractExplicitDelegation(requestText, { selfAgentId })
//      -> { targetAgentId, targetName, task } | null
//    Explicit orders only (delegate … to X / ask X to … / have X …),
//    targets resolved through the same DELEGATION_TARGETS table the
//    router uses. Mere mentions, self-delegation, and requests that
//    order no delegation extract nothing.
//  - buildSubDelegationMessage({ fromAgentId, targetName, task })
//      -> "[from: <sender> → <target>] <task>" — the exact shape the
//    shared delegationHeader parser accepts for the target agent.
//  - runExplicitDelegation({ requestText, fromAgentId, relayFn })
//      -> { delegated:false }
//       | { delegated:true, targetAgentId, subResults:[...] }
//    Executes through the injected relay; an uncompleted handoff is
//    reported as attempted with zero sub-results so the caller can
//    report it honestly instead of crediting the other Bot.
'use strict';

const { DELEGATION_TARGETS } = require('../config');

// Target matchers: every DELEGATION_TARGETS key, longest first so a
// multi-word name ("exec pm", "job coach") wins over a prefix of it.
// Keys match flexibly on spaces/hyphens, like the router's
// normalization (lowercase, spaces and hyphens stripped).
const TARGET_KEYS = Object.keys(DELEGATION_TARGETS)
  .sort((a, b) => b.length - a.length)
  .map((key) => {
    const pattern = key
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+')
      .replace(/-/g, '[\\s-]');
    return { key, agentId: DELEGATION_TARGETS[key], regex: new RegExp(`^${pattern}\\b`, 'i') };
  });

function matchTargetAt(text, pos) {
  const rest = text.slice(pos);
  for (const t of TARGET_KEYS) {
    const m = rest.match(t.regex);
    if (m) return { targetAgentId: t.agentId, targetName: m[0], end: pos + m[0].length };
  }
  return null;
}

function cleanTask(raw) {
  let task = String(raw || '').trim().replace(/^[:,\s]+/, '');
  // "Delegate … to the Researcher: ask them to confirm …" — the
  // sub-task is what follows the ask-them-to.
  task = task.replace(/^ask\s+(them|him|her|it)\s+to\s+/i, '');
  // Drop trailing meta-instructions addressed to the delegating Bot
  // ("Fold their answer into your reply …") — not part of the sub-task.
  task = task.replace(/\.?\s+Fold\s+(their|his|her|its|the)\s+answer\b[\s\S]*$/i, '.');
  return task.trim();
}

function extractExplicitDelegation(requestText, { selfAgentId } = {}) {
  const text = String(requestText || '');
  if (!text.trim()) return null;

  const finish = (found, taskRaw) => {
    if (!found) return undefined; // pattern absent — try the next one
    if (selfAgentId && found.targetAgentId === selfAgentId) return null; // self-delegation: no extraction
    const task = cleanTask(taskRaw);
    if (!task) return null;
    return { targetAgentId: found.targetAgentId, targetName: found.targetName, task };
  };

  // 1) "Delegate a sub-check to the Researcher: ask them to confirm …"
  const del = text.match(/\bdelegate\b/i);
  if (del) {
    const after = text.slice(del.index + del[0].length);
    const to = after.match(/\bto\s+(?:the\s+)?/i);
    if (to) {
      const found = matchTargetAt(text, del.index + del[0].length + to.index + to[0].length);
      const out = finish(found, found ? text.slice(found.end) : '');
      if (out !== undefined) return out;
    }
  }

  // 2) "Ask the CTO to check …" / "Ask the Researcher to confirm …"
  const askRe = /\bask\s+(?:the\s+)?/gi;
  let am;
  while ((am = askRe.exec(text)) !== null) {
    const found = matchTargetAt(text, am.index + am[0].length);
    if (!found) continue;
    const rest = text.slice(found.end);
    const toM = rest.match(/^\s+to\s+/i);
    if (!toM) continue;
    const out = finish(found, rest.slice(toM[0].length));
    if (out !== undefined) return out;
  }

  // 3) "Have the Researcher check … and report back."
  const haveRe = /\bhave\s+(?:the\s+)?/gi;
  let hm;
  while ((hm = haveRe.exec(text)) !== null) {
    const found = matchTargetAt(text, hm.index + hm[0].length);
    if (!found) continue;
    const out = finish(found, text.slice(found.end));
    if (out !== undefined) return out;
  }

  return null;
}

function buildSubDelegationMessage({ fromAgentId, targetName, task } = {}) {
  return `[from: ${fromAgentId} → ${targetName}] ${String(task || '').trim()}`;
}

async function runExplicitDelegation({ requestText, fromAgentId, relayFn } = {}) {
  const found = extractExplicitDelegation(requestText, { selfAgentId: fromAgentId });
  if (!found) return { delegated: false };
  const message = buildSubDelegationMessage({ fromAgentId, targetName: found.targetName, task: found.task });
  let subResults = [];
  try {
    const relayed = await relayFn(message, fromAgentId);
    if (Array.isArray(relayed)) subResults = relayed;
  } catch {
    // An uncompleted handoff is reported as attempted with zero
    // sub-results — never as a completed result (AC5).
    subResults = [];
  }
  return { delegated: true, targetAgentId: found.targetAgentId, subResults };
}

module.exports = { extractExplicitDelegation, buildSubDelegationMessage, runExplicitDelegation };
