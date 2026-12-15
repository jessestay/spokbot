// utils/userModelSelection.js — US-FW-066 (registry US-146):
// a user-facing model-selection surface: pick the crew's models
// in chat instead of editing a server config file.
//
// Persona campaign row #67 (LLM-agnostic) stayed
// WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT because routing honors
// configuration (models.yaml tier chains, the Gate 1
// served-routes guard) but the only selection mechanism was the
// models.yaml header's own instruction: "Edit this file to
// switch models." This module is the chat surface on top of the
// same config US-FW-053 / US-133 defines:
//
//  - classifyModelSelectionRequest(text) — tier / role / show / null
//  - applyModelSelection(config, selection) — validated, pure:
//    a tier selection makes the model the chain head with the
//    previous chain preserved as fallbacks; a role selection sets
//    only that role; an unavailable model is refused
//    ('unknown_model') and never written; an unknown tier is
//    refused ('unknown_tier'); the input config is never mutated.
//  - buildModelSelectionReply(result) — names what changed, or
//    plainly refuses, states nothing changed, and lists the
//    models that can be picked.
//  - describeModelSelection(config, query) — the effective model
//    for a tier (its chain head) or a role (its override, else
//    the crew default).
//
// The live-store helpers at the bottom persist selections for
// the poller path: the effective config is seeded from the
// routing layer's own models.yaml (via modelRouter/instancePaths,
// so the SPOKBOT_CONFIG_MODELS_YAML profile override is honored),
// role assignments persist in the state-dir selection store, and
// a tier change is ALSO written back to that models.yaml's chain
// order — modelRouter reloads it on the next poller process, so
// a tier switch made in chat is the chain the router walks.
'use strict';

const { DELEGATION_TARGETS } = require('../config');

// Role-name matchers: every DELEGATION_TARGETS key, longest first
// so a multi-word name wins over a prefix of it (same approach as
// utils/subDelegation.js). Keys match flexibly on spaces/hyphens,
// like the router's normalization.
const TARGET_KEYS = Object.keys(DELEGATION_TARGETS)
  .sort((a, b) => b.length - a.length)
  .map((key) => {
    const pattern = key
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+')
      .replace(/-/g, '[\\s-]');
    return { key, agentId: DELEGATION_TARGETS[key], regex: new RegExp(`^${pattern}\\b`, 'i') };
  });

function matchRoleAt(text, pos) {
  const rest = String(text || '').slice(pos);
  for (const t of TARGET_KEYS) {
    const m = rest.match(t.regex);
    if (m) return { roleId: t.agentId, name: m[0], end: pos + m[0].length };
  }
  return null;
}

function stripHeader(text) {
  return String(text || '').replace(/^\s*\[from:[^\]]*\]\s*/i, '');
}

function cleanModel(token) {
  return String(token || '').replace(/[.!?,;]+$/, '');
}

function classifyModelSelectionRequest(text) {
  const t = stripHeader(text).trim();
  if (!t) return null;

  // Show asks first — they ask about models but change nothing.
  let m = t.match(/\bwhat model is (?:the )?(\w+)\s+tier\b/i)
    || t.match(/\bwhich model is (?:the )?(\w+)\s+tier\b/i);
  if (m) return { kind: 'show', tier: m[1].toLowerCase() };
  m = t.match(/\b(?:what|which) model is (?:the )?(.+?)(?:\s+(?:using|on|running))?\s*\??\s*$/i);
  if (m) {
    const role = matchRoleAt(m[1], 0);
    if (role) return { kind: 'show', roleId: role.roleId };
    return null;
  }
  if (/\bwhat models?\b/i.test(t) && /\b(using|in effect|current)/i.test(t)) return null;

  // Tier selection: "<tier> tier to <model>".
  m = t.match(/(\w+)\s+tier\s+to\s+(\S+)/i);
  if (m) return { kind: 'tier', tier: m[1].toLowerCase(), model: cleanModel(m[2]) };

  // Role selection, model-first: "Use <model> for the CTO."
  m = t.match(/\buse\s+(\S+)\s+for\s+(?:the\s+)?(.+?)\s*\.?\s*$/i);
  if (m) {
    const role = matchRoleAt(m[2], 0);
    if (role) return { kind: 'role', roleId: role.roleId, model: cleanModel(m[1]) };
  }
  // Role selection, role-first: "Have the Lawyer use <model>.",
  // "Ask the Lawyer to use <model>.", "Switch the Lawyer to <model>."
  m = t.match(/\b(?:have|ask|switch|set)\s+(?:the\s+)?(.+?)\s+(?:to\s+)?use\s+(\S+)/i)
    || t.match(/\b(?:switch|set)\s+(?:the\s+)?(.+?)\s+to\s+(\S+)/i);
  if (m) {
    const role = matchRoleAt(m[1], 0);
    if (role) return { kind: 'role', roleId: role.roleId, model: cleanModel(m[2]) };
  }
  return null;
}

function cloneConfig(config) {
  return JSON.parse(JSON.stringify(config || {}));
}

function applyModelSelection(config, selection) {
  const next = cloneConfig(config);
  if (!selection || (selection.kind !== 'tier' && selection.kind !== 'role')) {
    return { ok: false, reason: 'not_a_selection', config: next, selection: selection || null };
  }
  const model = selection.model;
  const available = Array.isArray(next.availableModels) ? next.availableModels : [];
  if (selection.kind === 'tier') {
    if (!next.tiers || !Array.isArray(next.tiers[selection.tier])) {
      return { ok: false, reason: 'unknown_tier', config: next, selection, model, availableModels: available };
    }
  }
  if (!available.includes(model)) {
    return { ok: false, reason: 'unknown_model', config: next, selection, model, availableModels: available };
  }
  if (selection.kind === 'tier') {
    const chain = next.tiers[selection.tier];
    next.tiers[selection.tier] = [model, ...chain.filter(x => x !== model)];
    return { ok: true, config: next, change: { kind: 'tier', tier: selection.tier, model }, selection };
  }
  if (!next.roleModels || typeof next.roleModels !== 'object') next.roleModels = {};
  next.roleModels[selection.roleId] = model;
  return { ok: true, config: next, change: { kind: 'role', roleId: selection.roleId, model }, selection };
}

function buildModelSelectionReply(result) {
  if (!result) return 'No model selection was made.';
  if (result.ok && result.change) {
    const c = result.change;
    if (c.kind === 'tier') return `Done — the ${c.tier} tier now uses ${c.model} first (the previous models stay behind it as fallbacks).`;
    return `Done — ${c.roleId} now uses ${c.model}. No other Bot's model was changed.`;
  }
  const model = result.model || (result.selection && result.selection.model) || 'that model';
  const available = result.availableModels
    || (result.config && result.config.availableModels) || [];
  const list = available.length ? ` You can pick: ${available.join(', ')}.` : '';
  return `I can't switch to ${model} — nothing was changed.${list}`;
}

function describeModelSelection(config, query) {
  const cfg = config || {};
  if (query && query.tier) {
    const chain = (cfg.tiers || {})[query.tier];
    if (!chain || !chain.length) return `The ${query.tier} tier has no model configured.`;
    return `The ${query.tier} tier is using ${chain[0]}.`;
  }
  if (query && query.roleId) {
    const override = (cfg.roleModels || {})[query.roleId];
    if (override) return `${query.roleId} is using ${override} (its configured model).`;
    return `${query.roleId} is using ${cfg.defaultModel} (the crew default — no per-Bot override is set).`;
  }
  return `The crew default model is ${cfg.defaultModel}.`;
}

// ---- Live-store layer (poller wiring) ----

function selectionStorePath() {
  const instancePaths = require('./instancePaths');
  return instancePaths.statePath('model-selection.json');
}

function buildSelectionConfigFromRouter() {
  const { loadConfig } = require('./modelRouter');
  const raw = loadConfig() || {};
  const tiers = {};
  const available = [];
  for (const [tier, entries] of Object.entries(raw.tiers || {})) {
    const ids = (entries || []).map(e => (typeof e === 'string' ? e : e && e.id)).filter(Boolean);
    tiers[tier] = ids;
    for (const id of ids) if (!available.includes(id)) available.push(id);
  }
  const defaultModel = (tiers.smart && tiers.smart[0]) || available[0] || null;
  return { defaultModel, roleModels: {}, tiers, availableModels: available };
}

function loadEffectiveSelectionConfig() {
  const fs = require('fs');
  const seeded = buildSelectionConfigFromRouter();
  try {
    const stored = JSON.parse(fs.readFileSync(selectionStorePath(), 'utf8'));
    if (stored && typeof stored === 'object') {
      // The router's tiers/available set stay authoritative for
      // what can be served; the store carries role assignments
      // and any tier chain order a chat selection established.
      return {
        defaultModel: seeded.defaultModel,
        roleModels: stored.roleModels || {},
        tiers: stored.tiers && Object.keys(stored.tiers).length ? stored.tiers : seeded.tiers,
        availableModels: seeded.availableModels,
      };
    }
  } catch { /* no store yet — the seeded config is the truth */ }
  return seeded;
}

function saveSelectionConfig(config) {
  const fs = require('fs');
  const path = require('path');
  const file = selectionStorePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    roleModels: config.roleModels || {},
    tiers: config.tiers || {},
  }, null, 2));
}

// Write a tier chain's new order back to the models.yaml the
// router resolves. The reorder is a surgical text edit — the
// tier's entry blocks are reordered in place, so the file's
// comments and every entry's other fields survive untouched.
// The poller is a fresh process per cycle and modelRouter
// reloads the file, so the chat-made switch governs the next
// cycle. Returns false (no write) when the section shape is
// not the expected block-list form.
function writeTierChainToModelsYaml(tier, chainIds) {
  const fs = require('fs');
  const instancePaths = require('./instancePaths');
  const file = instancePaths.configPath('models.yaml');
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const tierRe = new RegExp(`^  ${tier}:\\s*$`);
  const start = lines.findIndex(l => tierRe.test(l));
  if (start < 0) return false;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^  \S/.test(lines[i]) || /^\S/.test(lines[i])) { end = i; break; }
  }
  const section = lines.slice(start + 1, end);
  const blocks = [];
  let cur = null;
  for (const line of section) {
    if (/^    - /.test(line)) { cur = [line]; blocks.push(cur); }
    else if (cur) cur.push(line);
    else return false; // unexpected content before the first entry
  }
  if (!blocks.length) return false;
  const idOf = (block) => {
    const m = block[0].match(/- id:\s*(\S+)/) || block[0].match(/-\s+(\S+)/);
    return m ? m[1] : null;
  };
  const byId = new Map(blocks.map(b => [idOf(b), b]));
  const reordered = [];
  for (const id of chainIds) if (byId.has(id)) { reordered.push(byId.get(id)); byId.delete(id); }
  for (const b of blocks) if (reordered.indexOf(b) < 0) reordered.push(b);
  const out = [...lines.slice(0, start + 1), ...reordered.flat(), ...lines.slice(end)];
  fs.writeFileSync(file, out.join('\n'));
  return true;
}

// One-call handler for the live intake paths: returns the reply
// text for a model-selection ask, or null when the message is
// not one (the caller then falls through to the normal path).
function handleModelSelectionAsk(text) {
  const selection = classifyModelSelectionRequest(text);
  if (!selection) return null;
  const config = loadEffectiveSelectionConfig();
  if (selection.kind === 'show') {
    return describeModelSelection(config, selection);
  }
  const result = applyModelSelection(config, selection);
  if (result.ok) {
    saveSelectionConfig(result.config);
    if (result.change.kind === 'tier') {
      try { writeTierChainToModelsYaml(result.change.tier, result.config.tiers[result.change.tier]); }
      catch (e) { console.error('[userModelSelection] models.yaml write-back failed:', e.message); }
    }
  }
  return buildModelSelectionReply(result);
}

module.exports = {
  classifyModelSelectionRequest,
  applyModelSelection,
  buildModelSelectionReply,
  describeModelSelection,
  loadEffectiveSelectionConfig,
  handleModelSelectionAsk,
};
