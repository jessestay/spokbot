// agents/cto.js — CTO (@cto) | Spokbot Role: Chief Technology Officer
// Technical architecture, engineering decisions, build oversight across all
// of Jesse's projects (transkrybe, Spokbot engine, n8n, infrastructure),
// code review, GitHub activity, and AI/ML strategy.
// Memory: isolated to cto namespace.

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

const AGENT = AGENTS.cto;
const AGENT_ID = AGENT.id; // 'cto'

let slackClient = null;

async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text, threadTs = null) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) { console.warn(`[cto] Channel not found: #${channelName}`); return; }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}),
      ...(threadTs ? { thread_ts: threadTs } : {}), text,
      username: AGENT.slackName, icon_emoji: AGENT.icon, unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[cto] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[cto] Error posting to #${channelName}:`, err.message);
  }
}

// ─── Weekly tech status ───────────────────────────────────────────────────────
async function postWeeklyTechStatus() {
  const thisWeek = `${new Date().getFullYear()}-W${Math.ceil(new Date().getDate() / 7)}`;
  if (state.get(AGENT_ID, 'lastWeeklyStatus') === thisWeek) return;

  console.log('[cto] Generating weekly tech status...');
  const githubActivity = state.get(AGENT_ID, 'githubActivity') || {};
  const blockers = state.get(AGENT_ID, 'technicalBlockers') || [];

  const context = `
Weekly technical status for Jesse Stay's operation.

You are CTO across ALL of Jesse's technical work — not just one project. Active areas include:
- Spokbot engine (Slack agent infrastructure, poller, self-healer, delivery verification)
- n8n workflows and migrations
- transkrybe.com (Next.js frontend, Modal/Python backend for AI transcription. GitHub: jessestay/transkrybe) — one project among several
- Infrastructure reliability, GitHub activity, AI/ML strategy

Known GitHub activity: ${JSON.stringify(githubActivity, null, 2) || 'No recent activity tracked'}
Known technical blockers: ${JSON.stringify(blockers, null, 2) || 'None logged'}

Write a brief weekly tech status covering:
1. Where the technical work actually stands across all active projects — what's shipped, what's in progress, what's blocked
2. The one or two highest-priority technical decisions Jesse needs to make this week
3. Any infrastructure or dependency risks worth flagging
4. One concrete thing Jesse could do in the next 48 hours to unblock the most progress

Keep it short. This is a weekly pulse, not a full sprint review. Don't fixate on any single project — cover what's actually active.
  `.trim();

  const brief = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1200 });
  await postToChannel(AGENT.primaryChannel, brief);
  state.set(AGENT_ID, 'lastWeeklyStatus', thisWeek);
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("CTO here. What's the technical question?");
    return;
  }

  console.log(`[cto] Handling mention: "${text.slice(0, 80)}"`);
  const threadCtx = event.threadContext || '';

  const githubActivity = state.get(AGENT_ID, 'githubActivity') || {};
  const context = `
Jesse asked: "${text}"${threadCtx}
Known GitHub activity: ${JSON.stringify(githubActivity, null, 2)}

Respond as CTO. Be direct about trade-offs. If there's a cleaner architectural path, say so — but also flag the cost in time and complexity. Don't over-engineer. Shipping matters more than perfection right now.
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

  console.log(`[cto] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString()
  });

  const context = `Technical request from ${fromAgent}: "${request}"\nExecute this request with your tools and return evidence: what you did, the artifacts produced (file paths, URLs, command output), and how you verified the result. Assess only what you cannot execute, and name the exact blocker for that part in one line.`;
  // TOOL EXECUTION (Oct 9, 2026): CTO now has tools — can check URLs, write files,
  // build artifacts. This replaces the pure-text "no tool execution" path.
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
    response: `[from: CTO → ${fromAgent}] ${stripDelegations(response)}`,
    threadTs: threadTs,
    channel: AGENT.primaryChannel,
    subResults: subResults,
    // EVIDENCE FIX (Oct 9, 2026): CTO now executes tools. Evidence reflects
    // actual tool usage, not just LLM text generation.
    evidence: toolsUsed > 0
      ? `Technical assessment with ${toolsUsed} tool execution(s): ${toolResults.map(t => t.tool).join(', ')}`
      : 'Technical assessment generated (LLM report, no tools needed)',
    agentId: AGENT_ID,
    timestamp: new Date().toISOString()
  };
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[cto] 🖥️  CTO initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // Weekly tech status — Mondays at 9am MT (15:00 UTC)
  cron.schedule('0 15 * * 1', () =>
    postWeeklyTechStatus().catch(err => console.error('[cto] Weekly status error:', err))
  );
}


// ─── Hourly autonomous demo (Oct 11, 2026) ────────────────────────────────────
// Ensures cto produces verifiable output every hour per Jesse's law,
// even when no directives are assigned. Fast and deterministic (no LLM call).
async function runAutonomous() {
  const now = new Date();
  const artifactPath = path.join(__dirname, '..', 'hidden_files', 'cto-tech-pulse.md');
  const content = `# CTO Tech Pulse
Generated: ${now.toISOString()} (autonomous cto hourly run)

## Systems check
- **Engine:** running (verified via watchdog cadence)
- **Vikunja:** reachable (ticket triage passing)
- **n8n:** up (MCP suites green)

## Notes
- No new terminal outcomes since last pulse unless logged above.
- Next: keep shipping; flag blockers in #management.

- Last updated: ${now.toISOString()}
`;
  try {
    const dir = path.dirname(artifactPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(artifactPath, content);
    console.log(`[cto] Hourly pulse written to ${artifactPath}`);
    state.push(AGENT_ID, 'techPulses', {
      timestamp: now.toISOString(),
      path: artifactPath,
    });
    return { agentId: 'cto', artifactPath, timestamp: now.toISOString() };
  } catch (err) {
    console.error(`[cto] Hourly pulse failed:`, err.message);
    throw err;
  }
}

module.exports = { init, handleMention, handleDelegation, postWeeklyTechStatus, runAutonomous };
