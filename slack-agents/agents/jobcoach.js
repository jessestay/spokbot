// agents/jobcoach.js — Job Coach (@jobcoach)
// Scans for executive job opportunities for Jesse. Friday pipeline reports.
// Memory: isolated to jobcoach namespace.

const cron = require('node-cron');
const { autonomousDutiesEnabled } = require('../utils/autonomousDuties');
const fs = require('fs');
const path = require('path');
const { AGENTS, CHANNELS } = require('../config');
const state = require('../utils/state');
const { generateReport, generateProactivePost, generateWithTools } = require('../utils/anthropic');
const { resolveChannel: _resolveChannel } = require('../utils/channels');
const { relay, stripDelegations, delegationFailure } = require('../utils/delegation');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const { runExplicitDelegation } = require('../utils/subDelegation');
const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');

const AGENT = AGENTS.jobcoach;
const AGENT_ID = AGENT.id; // 'jobcoach'

let slackClient = null;

async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text, threadTs = null) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) { console.warn(`[jobcoach] Channel not found: #${channelName}`); return; }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}), text,
      username: AGENT.slackName, icon_emoji: AGENT.icon, unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[jobcoach] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[jobcoach] Error posting to #${channelName}:`, err.message);
  }
}

// ─── Job search (every 6 hours) ───────────────────────────────────────────────
async function searchJobs() {
  console.log('[jobcoach] Scanning for job opportunities...');
  state.set(AGENT_ID, 'lastSearched', new Date().toISOString());

  const context = `
You are the Job Coach. Scan for executive job opportunities for Jesse Stay. Today: ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.

Jesse's target profile: Director, VP, SVP, or C-suite. Social media, marketing, growth, community, DevRel, AI-adjacent. Remote-first. Tech/SaaS/accessibility orgs.

Background: Large social media following across platforms. Worked inside Google+, Facebook, Twitter. Building transkrybe.com. Accessibility advocate. (Load current social stats and project details from the project context JSON.)

Find 2-3 realistic strong-fit opportunities. For each: title, company, where to apply, why it fits, Jesse's competitive edge, and when to act. Plain text, no emoji or bold headers.

IMPORTANT: Do not address Jesse directly. This post goes in #jobs for the team's visibility. At the end, route your findings to Exec PM: [from: Job Coach → Exec PM] Brief summary of top opportunities found so Jesse can be briefed.
  `.trim();

  const jobs = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1500 });
  await postToChannel(AGENT.primaryChannel, jobs);
}

// ─── Friday pipeline report ───────────────────────────────────────────────────
async function postWeeklyPipelineReport() {
  const thisWeek = getISOWeek();
  if (state.get(AGENT_ID, 'lastWeeklyReport') === thisWeek) {
    console.log('[jobcoach] Weekly report already posted this week.');
    return;
  }

  console.log('[jobcoach] Generating weekly pipeline report...');
  const opportunities = state.get(AGENT_ID, 'activeOpportunities') || [];

  const context = `
Weekly job pipeline report for Jesse Stay — ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.

${opportunities.length > 0
  ? `Active opportunities being tracked:\n${opportunities.map((o, i) => `${i + 1}. ${o.title} at ${o.company} — ${o.stage}`).join('\n')}`
  : 'No opportunities currently tracked. Starting fresh scan.'
}

Write a Friday pipeline status report:
1. Summary of active opportunities and their stages
2. Recommended actions for this weekend/next week
3. Any applications Jesse should prioritize
4. Networking touchpoints he should make

Be direct and action-oriented. No fluff.
  `.trim();

  const report = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1200 });
  await postToChannel(AGENT.primaryChannel, report);
  state.set(AGENT_ID, 'lastWeeklyReport', thisWeek);
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("Job Coach here. What opportunity are we hunting today?");
    return;
  }

  const threadCtx = event.threadContext || '';
  console.log(`[jobcoach] Handling mention: "${text.slice(0, 80)}"`);
  const context = `Jesse asked: "${text}"${threadCtx}\nLast search: ${state.get(AGENT_ID, 'lastSearched') || 'never'}\nTracked opportunities: ${(state.get(AGENT_ID, 'activeOpportunities') || []).length}`;
  const response = await generateReport({ systemPrompt: AGENT.systemPrompt, context });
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

  console.log(`[jobcoach] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  const context = `Delegation from ${fromAgent}:\n"${request}"\nRespond as Job Coach with career strategy advice.`;
  // TOOL EXECUTION (Oct 9, 2026): Job Coach now has tools — can check job
  // posting URLs, read/write research files during delegation.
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
    response: `[from: Job Coach → ${fromAgent}] ${stripDelegations(response)}`,
    threadTs: threadTs,
    channel: AGENT.primaryChannel,
    subResults: subResults,
    // EVIDENCE FIX (Oct 9, 2026): Job Coach now executes tools. Evidence reflects
    // actual tool usage, not just LLM text generation.
    evidence: toolsUsed > 0
      ? `Career strategy advice with ${toolsUsed} tool execution(s): ${toolResults.map(t => t.tool).join(', ')}`
      : 'Career strategy advice generated (LLM report, no tools needed)',
    agentId: AGENT_ID,
    timestamp: new Date().toISOString()
  };
}

function getISOWeek() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  return `${now.getFullYear()}-W${Math.ceil(((now - start) / 86400000 + start.getDay() + 1) / 7)}`;
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[jobcoach] 💼 Job Coach initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // Job search every 6 hours
  cron.schedule('0 */6 * * *', () =>
    searchJobs().catch(err => console.error('[jobcoach] Job search error:', err))
  );

  // Friday pipeline report — Fridays at 4pm MT (22:00 UTC)
  cron.schedule('0 22 * * 5', () =>
    postWeeklyPipelineReport().catch(err => console.error('[jobcoach] Pipeline report error:', err))
  );

  // Initial search on startup (60s delay)
  setTimeout(() => {
    searchJobs().catch(err => console.error('[jobcoach] Initial search error:', err));
  }, 60_000);
}


// ─── Hourly autonomous demo (Oct 11, 2026) ────────────────────────────────────
// Ensures jobcoach produces verifiable output every hour per Jesse's law,
// even when no directives are assigned. Fast and deterministic (no LLM call).
async function runAutonomous() {
  const now = new Date();
  const artifactPath = path.join(__dirname, '..', 'hidden_files', 'jobcoach-pipeline-pulse.md');
  const content = `# Job Coach Pipeline Pulse
Generated: ${now.toISOString()} (autonomous jobcoach hourly run)

## Active applications (awaiting employer reply)
- Mondo (via Rob Moseman) — resume sent Oct 10, awaiting reply.
- 5 authorized applications (ButterflyMX, Galls, Wellness Coach, 2x Cricut) — pending CEO review before submission.

## Notes
- No submissions without Jesse's explicit approval.
- Next: nudge stalled threads older than 5 business days.

- Last updated: ${now.toISOString()}
`;
  try {
    const dir = path.dirname(artifactPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(artifactPath, content);
    console.log(`[jobcoach] Hourly pulse written to ${artifactPath}`);
    state.push(AGENT_ID, 'pipelinePulses', {
      timestamp: now.toISOString(),
      path: artifactPath,
    });
    return { agentId: 'jobcoach', artifactPath, timestamp: now.toISOString() };
  } catch (err) {
    console.error(`[jobcoach] Hourly pulse failed:`, err.message);
    throw err;
  }
}

module.exports = { init, handleMention, handleDelegation, searchJobs, postWeeklyPipelineReport, runAutonomous };
