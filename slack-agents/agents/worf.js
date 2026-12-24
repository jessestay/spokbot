// agents/worf.js — Worf (@worf) | Spokbot Role: Security & Privacy Officer
// US-FW-205: Worf as an executing roster agent.
//
// Worf owns the crew's private-data decisions. His instrument is the
// private-data gate (hands/servers/worf-gate, US-FW-206): deterministic
// policy over requester role × data class × action × destination,
// returning allow / redact / deny / escalate, with every decision
// audited (metadata only). His deterministic remit — policy listing,
// gate decisions, credential-placement checks (presence by name only),
// audit summaries — executes WITHOUT a model call; anything else falls
// through to the standard generation path with his system prompt.
//
// The contract (from steward/README.md): never transmit values, policy
// before retrieval, refusals are the feature, audit everything. Worf
// holds no passwords; credentials are handled by name and reference.
'use strict';

const { AGENTS } = require('../config');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const state = require('../utils/state');
const gateCore = require('../../hands/servers/worf-gate/src/gateCore');
const { requestGateDecision } = require('../utils/worfGateClient');

const AGENT = AGENTS.worf;
const AGENT_ID = 'worf';

let slackClient = null;

function init(app) {
  // Both hosts pass an object carrying .client (the Bolt app in the
  // interactive bot, { client } in the directive poller).
  if (app && app.client) slackClient = app.client;
  console.log('[worf] 🛡️ Worf initialized — security & privacy, gate-first');
}

// ─── Deterministic remit ────────────────────────────────────────────────────
// Exported for tests. deps (all optional):
//   policy        — a loaded gate policy (default: the real policy file)
//   auditEntries  — audit entries to summarize (default: read the log)
//   decideFn      — decision function (default: the real gate client)
//   env           — environment for presence checks (default process.env)
//   requesterRole — the role a placement/decision is requested for
//   gateOptions   — passthrough options for the gate client

async function defaultDecide(request, deps) {
  return requestGateDecision(request, deps.gateOptions || {});
}

function policyReply(policy) {
  const ownerOnly = policy.ownerOnlyClasses.join(', ');
  return [
    `Worf gate policy (version ${policy.version}):`,
    `• Data classes: ${policy.classes.join(', ')}`,
    `• The owner-only classes: ${ownerOnly} — crew requests escalate to Jesse; I act on them only under a flagged owner directive, and never to forward or publish.`,
    `• Actions: ${policy.actions.join(', ')}`,
    `• Destinations: ${policy.destinations.join(', ')}`,
    'Every request is decided by the gate before the data is touched, and every decision is audited (metadata only — never values).',
  ].join('\n');
}

function auditReply(entries) {
  if (!entries || entries.length === 0) {
    return 'Gate audit: no decisions on record yet. Nothing has been decided, so nothing private has been processed through the gate.';
  }
  const counts = { allow: 0, redact: 0, deny: 0, escalate: 0 };
  for (const e of entries) {
    if (counts[e.decision] !== undefined) counts[e.decision] += 1;
  }
  const recent = entries.slice(-5).reverse().map((e) =>
    `• ${e.requesterRole} ${e.dataClass}/${e.action} (${e.dataRef}) → ${e.decision} (${e.reason})`);
  return [
    `Gate audit — last ${entries.length} decision(s): allow ${counts.allow}, redact ${counts.redact}, deny ${counts.deny}, escalate ${counts.escalate}.`,
    'Most recent:',
    ...recent,
  ].join('\n');
}

function parseDecideRequest(text) {
  const kv = {};
  for (const m of String(text).matchAll(/(\w+)=([^\s]+)/g)) {
    kv[m[1].toLowerCase()] = m[2];
  }
  const purposeMatch = String(text).match(/purpose=(.+)$/i);
  return {
    requesterRole: kv.role || kv.requesterrole || 'ceo',
    dataRef: kv.ref || kv.dataref || '',
    dataClass: kv.class || kv.dataclass || '',
    action: kv.action || '',
    purpose: purposeMatch ? purposeMatch[1].trim() : 'decision requested through Worf',
    destination: kv.destination || 'internal',
  };
}

async function handleRemitCommand(requestText, deps = {}) {
  const text = String(requestText || '').trim();
  if (!text) return { handled: false };

  // 1) Structured gate decision: "decide class=… action=… ref=… role=… purpose=…"
  if (/^decide\b/i.test(text)) {
    const request = parseDecideRequest(text);
    const decideFn = deps.decideFn || defaultDecide;
    const decision = await decideFn(request, deps);
    return {
      handled: true,
      reply: `Gate decision: ${decision.decision} (${decision.reason}) — ${request.dataClass}/${request.action} on ${request.dataRef} for ${request.requesterRole}. The decision is in the gate audit.`,
    };
  }

  // 2) Credential placement / presence: "place credential NAME"
  const cred = text.match(/(?:place|check|verify)\s+credential\s+([A-Za-z0-9_.\-]+)/i)
    || text.match(/credential\s+([A-Za-z0-9_.\-]+)/i);
  if (cred) {
    const name = cred[1];
    const env = deps.env || process.env;
    const present = typeof env[name] === 'string' && env[name].length > 0;
    const decideFn = deps.decideFn || defaultDecide;
    const decision = await decideFn({
      requesterRole: deps.requesterRole || 'ceo',
      dataRef: name,
      dataClass: 'credentials',
      action: 'store',
      purpose: 'credential placement check by Worf',
      destination: 'internal',
    }, deps);
    if (!present) {
      return {
        handled: true,
        reply: `needs-you: credential ${name} is not present in the secret store under that name, so there is nothing to place. (Checked by name only.) Gate decision for a placement: ${decision.decision} (${decision.reason}).`,
      };
    }
    if (decision.decision !== 'allow') {
      return {
        handled: true,
        reply: `blocked: the gate decided ${decision.decision} (${decision.reason}) for placing credential ${name}. Nothing was placed.`,
      };
    }
    return {
      handled: true,
      reply: `done: credential ${name} is present in the secret store and the gate allows the placement (${decision.reason}). Checked by name only — the value was not read, and it appears nowhere in this reply or the audit.`,
    };
  }

  // 3) Gate audit summary
  if (/\baudit\b/i.test(text)) {
    const entries = deps.auditEntries || gateCore.createAuditor({}).readRecent(deps.auditLimit || 20);
    return { handled: true, reply: auditReply(entries) };
  }

  // 4) Policy listing
  if (/\b(policy|classes|data classes)\b/i.test(text)) {
    const policy = deps.policy || gateCore.loadPolicy(deps.policyPath);
    return { handled: true, reply: policyReply(policy) };
  }

  return { handled: false };
}

// ─── Delegation ─────────────────────────────────────────────────────────────
async function handleDelegation(messageText, visitedAgents = new Set(), channelId = null, threadTs = null) {
  const match = parseDelegationForAgent(messageText, AGENT_ID);
  if (!match) return false;

  const fromAgent = match.from;
  const request = match.request;
  console.log(`[worf] Delegation from ${fromAgent}: "${request.slice(0, 80)}"`);

  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString(),
  });

  const remit = await handleRemitCommand(request, {
    requesterRole: gateCore.canonicalRole(fromAgent),
  }).catch((e) => ({ handled: true, reply: `blocked: the remit failed before any data was touched (${e.message}). Nothing proceeded.` }));
  if (remit.handled) {
    return {
      completed: true,
      response: remit.reply,
      agentId: AGENT_ID,
      timestamp: new Date().toISOString(),
    };
  }

  // Fall through to the standard generation path, as every agent does.
  const { generateWithTools } = require('../utils/anthropic');
  const { relay, stripDelegations } = require('../utils/delegation');
  const { legTurnSystemPrompt } = require('../utils/legTurnPrompt');
  const { runExplicitDelegation } = require('../utils/subDelegation');
  const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');

  const explicitDelegation = await runExplicitDelegation({
    requestText: request, fromAgentId: AGENT_ID,
    relayFn: (t, f) => relay(t, f, visitedAgents, channelId),
  }).catch(() => ({ delegated: false }));
  const subDelegationContext = !explicitDelegation || !explicitDelegation.delegated ? '' : (
    (explicitDelegation.subResults || []).length
      ? `\n\nA sub-delegation ordered in this request has ALREADY been executed: ${explicitDelegation.subResults.map(s => `${s.agentId} returned: "${s.result && s.result.response ? String(s.result.response).replace(/^\[from:[^\]]+\]\s*/i, '') : ''}"`).join('; ')} — fold this real result into your reply and name who provided it.`
      : '\n\nA sub-delegation ordered in this request was attempted but did NOT complete — say so honestly in your reply.'
  );

  const context = `Security/privacy request from ${fromAgent}:\n"${request}"\n\nAnswer as the security officer. If the request involves private data, name the data class and what the gate would need to decide before anything proceeds.${subDelegationContext}`;
  const memoryInjection = await buildMemoryInjectionSafe({ agentId: AGENT_ID, query: request });
  const { response } = await generateWithTools({
    systemPrompt: legTurnSystemPrompt(AGENT_ID, AGENT),
    legTurn: true,
    context: appendMemoryContext(context, memoryInjection),
    memoryRecordCount: memoryInjection && Array.isArray(memoryInjection.records) ? memoryInjection.records.length : 0,
    maxTokens: 2000,
    agentId: AGENT_ID,
  });
  const relayed = await relay(response, AGENT_ID, visitedAgents, channelId).catch(() => null);
  return {
    completed: true,
    response: stripDelegations(relayed || response),
    agentId: AGENT_ID,
    timestamp: new Date().toISOString(),
  };
}

// ─── Mention ────────────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say('Worf here. Privacy decisions, credential checks, gate audit — what do you need decided?');
    return;
  }
  const remit = await handleRemitCommand(text, { requesterRole: 'ceo' }).catch(() => ({ handled: false }));
  if (remit.handled) {
    await say(remit.reply);
    return;
  }
  await say('That is outside my deterministic remit — route it as a delegation ([from: You → Worf] …) and I will take it up with the full context. If it touches private data, it goes through the gate first either way.');
}

// No scheduled autonomous duties in phase 1: Worf acts on directives and
// on gate calls, not on a timer.
async function runAutonomous() {}

module.exports = { init, handleMention, handleDelegation, runAutonomous, handleRemitCommand };
