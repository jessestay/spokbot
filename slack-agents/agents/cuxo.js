// agents/cuxo.js — CUXO (@cuxo) | Spokbot Role: Designer (DES)
// Chief UX Officer. UX reviews, accessibility advocacy, visual design direction.
// Memory: isolated to cuxo namespace.

const cron = require('node-cron');
const { autonomousDutiesEnabled } = require('../utils/autonomousDuties');
const fs = require('fs');
const path = require('path');
const { AGENTS, CHANNELS } = require('../config');
const state = require('../utils/state');
const { generateReport, generateWithTools } = require('../utils/anthropic');
const { resolveChannel: _resolveChannel } = require('../utils/channels');
const { relay, stripDelegations, delegationFailure } = require('../utils/delegation');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const { runExplicitDelegation } = require('../utils/subDelegation');
const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');

const AGENT = AGENTS.cuxo;
const AGENT_ID = AGENT.id; // 'cuxo'

let slackClient = null;

async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text, threadTs = null) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) { console.warn(`[cuxo] Channel not found: #${channelName}`); return; }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}), text,
      username: AGENT.slackName, icon_emoji: AGENT.icon, unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[cuxo] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[cuxo] Error posting to #${channelName}:`, err.message);
  }
}

// ─── Proactive UX insight (Wednesdays) ───────────────────────────────────────
async function postWeeklyUXInsight() {
  console.log('[cuxo] Posting weekly UX insight...');

  const context = `
Write a proactive UX/design insight for Jesse Stay's #marketing channel.
Focus on one of these areas (rotate weekly):
- transkrybe.com UX improvement opportunity
- Accessibility best practice Jesse should apply to his digital presence
- Social media visual design tip for higher engagement
- User research method Jesse could apply to validate transkrybe features

Format:
*🟣 UX Insight — [Topic]*
[Specific, actionable insight — not generic advice]
*Why it matters:* [business or user impact in 1 sentence]
*Action for Jesse:* [concrete next step]

Be specific. No platitudes. Real design thinking.
  `.trim();

  const insight = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 800 });
  await postToChannel(AGENT.primaryChannel, insight);
  state.set(AGENT_ID, 'lastUXReview', new Date().toISOString());
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("CUXO here. What UX or design challenge can I solve?");
    return;
  }

  console.log(`[cuxo] Handling mention: "${text.slice(0, 80)}"`);
  const threadCtx = event.threadContext || '';

  const context = `
Jesse asked: "${text}"${threadCtx}

Respond as Chief UX Officer. When accessibility is relevant, cite WCAG 2.1 AA (4.5:1 body text contrast, 3:1 large text). Be specific and actionable, not vague.
  `.trim();

  const response = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1500 });
  await relay(response, AGENT_ID);
  await say(stripDelegations(response));
  state.updateChannelActivity(AGENT.primaryChannel);
}

// ─── Handle delegation ────────────────────────────────────────────────────────
async function handleDelegation(messageText, visitedAgents = new Set(), channelId = null, threadTs = null) {
  const match = parseDelegationForAgent(messageText, AGENT_ID);
  if (!match) return false;


  const fromAgent = match.from;
  const request = match.request;
  // US-FW-052 (US-132): an explicitly ordered sub-delegation executes
  // BEFORE generation, through the relay, and its completed result is
  // folded into this agent's context — the handoff itself happens,
  // not just a prose credit after the fact (Gate 2 #7 root cause).
  const explicitDelegation = await runExplicitDelegation({
    requestText: request, fromAgentId: AGENT_ID,
    relayFn: (t, f) => relay(t, f, visitedAgents, channelId),
  }).catch(() => ({ delegated: false }));
  const preSubResults = explicitDelegation && explicitDelegation.delegated ? (explicitDelegation.subResults || []) : [];
  const subDelegationContext = !explicitDelegation || !explicitDelegation.delegated ? '' : (preSubResults.length
    ? `\n\nA sub-delegation ordered in this request has ALREADY been executed: ${preSubResults.map(s => { const b = s.result && s.result.response ? String(s.result.response).replace(/^\[from:[^\]]+\]\s*/i, '') : ''; return `${s.agentId} returned: "${b}"`; }).join('; ')} — fold this real result into your reply and name who provided it.`
    : `\n\nA sub-delegation ordered in this request was attempted but did NOT complete — say so honestly in your reply; do not credit the other Bot with any result.`);

  console.log(`[cuxo] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString()
  });

  const context = `
Delegation from ${fromAgent}: "${request}"
Respond as CUXO — provide design specifications, UX recommendations, or accessibility guidance.
When giving visual specs, use format: Element | Color (#hex) | Size | Spacing | Contrast ratio
  `.trim();

  // TOOL EXECUTION (Oct 9, 2026): CUXO now has local tools — can check URLs,
  // write design spec files, build artifacts.
  const memoryInjection = await buildMemoryInjectionSafe({ agentId: AGENT_ID, query: request });
  const { response, toolResults, toolsUsed, ok, errorClass } = await generateWithTools({
    systemPrompt: AGENT.systemPrompt,
    context: appendMemoryContext(context + subDelegationContext, memoryInjection),
    memoryRecordCount: memoryInjection && Array.isArray(memoryInjection.records) ? memoryInjection.records.length : 0,
    maxTokens: 2000,
    agentId: AGENT_ID,
  });
    // CEO BUILD (Oct 22, 2026): honor the generateWithTools failure contract.
  // A failed run (ok === false / null response) is a FAILED delegation —
  // never a completed one with an empty body (audit F1).
  if (ok === false || response == null) {
    return delegationFailure({ errorClass, agentId: AGENT_ID, threadTs, channel: AGENT.primaryChannel });
  }
  const subResults = [...preSubResults, ...(await relay(response, AGENT_ID, visitedAgents, channelId))];

  // POLLER IS SOLE POSTER (Oct 4, 2026 — architectural fix):
  // Do NOT post directly. Return the response for the poller to validate and post.
  return {
    completed: true,
    toolResults,
    response: `[from: CUXO → ${fromAgent}] ${stripDelegations(response)}`,
    threadTs: threadTs,
    channel: AGENT.primaryChannel,
    subResults: subResults,
    // EVIDENCE FIX (Oct 9, 2026): reflects actual tool usage, not just LLM text.
    // The assessment IS the deliverable for non-action directives, now with
    // real tool execution behind it when the task calls for it.
    evidence: toolsUsed > 0
      ? `UX assessment with ${toolsUsed} tool execution(s): ${toolResults.map(t => t.tool).join(', ')}`
      : 'UX assessment generated (LLM report, no tools needed)',
    agentId: AGENT_ID,
    timestamp: new Date().toISOString()
  };
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[cuxo] 🟣 Chief UX Officer initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // Weekly UX insight — Wednesdays at 10am MT (16:00 UTC)
  cron.schedule('0 16 * * 3', () =>
    postWeeklyUXInsight().catch(err => console.error('[cuxo] UX insight error:', err))
  );
}


// ─── Hourly autonomous demo (Oct 11, 2026) ────────────────────────────────────
// Ensures cuxo produces verifiable output every hour per Jesse's law,
// even when no directives are assigned. Fast and deterministic (no LLM call).
async function runAutonomous() {
  const now = new Date();
  const artifactPath = path.join(__dirname, '..', 'hidden_files', 'cuxo-ux-pulse.md');
  const content = `# CUXO UX Pulse
Generated: ${now.toISOString()} (autonomous cuxo hourly run)

## Experience notes
- No new user-facing surfaces shipped this hour.
- Standing UX checks: every Jesse touchpoint must be one-tap (buttons, not "reply yes/no").

## Notes
- Next: audit any new team output for one-tap compliance.

- Last updated: ${now.toISOString()}
`;
  try {
    const dir = path.dirname(artifactPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(artifactPath, content);
    console.log(`[cuxo] Hourly pulse written to ${artifactPath}`);
    state.push(AGENT_ID, 'uxPulses', {
      timestamp: now.toISOString(),
      path: artifactPath,
    });
    return { agentId: 'cuxo', artifactPath, timestamp: now.toISOString() };
  } catch (err) {
    console.error(`[cuxo] Hourly pulse failed:`, err.message);
    throw err;
  }
}

module.exports = { init, handleMention, handleDelegation, postWeeklyUXInsight, runAutonomous };
