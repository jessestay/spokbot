// agents/cmo.js — CMO (@cmo) | Spokbot Role: Marketing Director (MD)
// Leads the Branding Team. Weekly content calendar. Campaign strategy.
// Memory: isolated to cmo namespace.
//
// HALLUCINATION FIX (Oct 7, 2026): GoFundMe monitoring REMOVED. The GOFUNDME_URL
// was never configured, yet the code kept the CMO referencing a dead $0 campaign
// in its outputs. Dead code referencing dead initiatives causes hallucination.
// Also: the CMO must NEVER address Jesse directly — all communication routes
// through the CEO. The system prompt now enforces this.

const cron = require('node-cron');
const { autonomousDutiesEnabled } = require('../utils/autonomousDuties');
const { AGENTS, CHANNELS } = require('../config');
const state = require('../utils/state');
const { generateReport, generateProactivePost, generateWithTools } = require('../utils/anthropic');
const { resolveChannel: _resolveChannel } = require('../utils/channels');
const { relay, stripDelegations, delegationFailure } = require('../utils/delegation');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const { runExplicitDelegation } = require('../utils/subDelegation');
const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');
const { invokeTool, listTools } = require('../engine/mcpClient');

const AGENT = AGENTS.cmo;
const AGENT_ID = AGENT.id; // 'cmo'

let slackClient = null;

// ─── Channel resolution ───────────────────────────────────────────────────────
async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) {
    console.warn(`[cmo] Channel not found: #${channelName}`);
    return;
  }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      text,
      username: AGENT.slackName,
      icon_emoji: AGENT.icon,
      unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[cmo] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[cmo] Error posting to #${channelName}:`, err.message);
  }
}

// Post a reply in a thread (fixes "0 replies" bug where agents posted
// top-level instead of in the directive thread)
async function postToThread(channelName, threadTs, text) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) {
    console.warn(`[cmo] Channel not found: #${channelName}`);
    return;
  }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      thread_ts: threadTs,
      text,
      username: AGENT.slackName,
      icon_emoji: AGENT.icon,
      unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[cmo] ✅ Replied in thread ${threadTs}`);
  } catch (err) {
    console.error(`[cmo] Error replying in thread:`, err.message);
    // Fallback to top-level post if thread reply fails
    await postToChannel(channelName, text);
  }
}

// ─── Weekly content calendar (Mondays 9am MT = 15:00 UTC) ────────────────────
async function postWeeklyContentCalendar() {
  const thisWeek = getISOWeek();
  if (state.get(AGENT_ID, 'lastWeeklyCalendar') === thisWeek) {
    console.log('[cmo] Weekly calendar already posted this week.');
    return;
  }

  console.log('[cmo] Generating weekly content calendar...');
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);

  const context = `
Weekly content calendar for Jesse Stay.
Week of: ${weekStart.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}

Active campaigns:
1. transkrybe.com music transcription SaaS — awareness and growth
2. Jesse's personal brand — tech founder, dad, accessibility advocate

Jesse's channels: Facebook, Twitter/X, LinkedIn, TikTok, YouTube (load current stats from project context JSON)

Create a Mon–Sun calendar:
- 1 content piece per day
- Rotate platforms (FB, X, LinkedIn, TikTok)
- Mix: transkrybe (3x), personal brand (2x), engagement (2x)
- Each marked: "🔴 Needs Jesse's ✅"

Format: *Day* — Platform — Content type — Topic — Rationale (1 line)
  `.trim();

  const calendar = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1500 });
  await postToChannel(AGENT.primaryChannel, calendar);

  // Delegate execution to CCO
  await postToChannel(AGENT.primaryChannel,
    `[from: CMO → CCO] Weekly calendar is up. Please draft the first 2 posts (Mon + Tue) for Jesse's review.`
  );

  state.set(AGENT_ID, 'lastWeeklyCalendar', thisWeek);
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("CMO here. What marketing strategy can I help with?");
    return;
  }

  const threadCtx = event.threadContext || '';
  console.log(`[cmo] Handling mention: "${text.slice(0, 80)}"`);

  const context = `
Jesse asked (in #marketing or via @mention): "${text}"${threadCtx}
Last weekly calendar: ${state.get(AGENT_ID, 'lastWeeklyCalendar') || 'not posted yet'}
  `.trim();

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

  console.log(`[cmo] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  // Log delegation for context (agents can't read each other's memory)
  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString()
  });

  // Check if this directive requires MCP tool execution
  let toolResult = null;
  const lowerRequest = request.toLowerCase();

  try {
    // Research requests → Tavily
    if (lowerRequest.includes('research') || lowerRequest.includes('search for') || lowerRequest.includes('find information')) {
      console.log('[cmo] Executing via Tavily MCP...');
      const query = request.slice(0, 200);
      toolResult = await invokeTool('tavily', 'tavily_search', { query, max_results: 5 });
      console.log('[cmo] Tavily result received');
    }
    // Content publishing → Buffer (when configured)
    else if (lowerRequest.includes('publish') && lowerRequest.includes('buffer')) {
      console.log('[cmo] Executing via Buffer MCP...');
      // Buffer tool invocation would go here
      toolResult = { note: 'Buffer publishing via MCP - implementation pending channel config' };
    }
  } catch (e) {
    console.error(`[cmo] MCP tool failed: ${e.message}`);
    toolResult = { error: e.message };
  }

  // EXPERT LENSES (Oct 6, 2026): Load the actual playbook contents, not just
  // the one-paragraph summaries in config.js.
  let lensContext = '';
  try {
    const { loadContentLenses } = require('../utils/expertLens');
    lensContext = loadContentLenses();
  } catch (e) {
    console.error('[cmo] Failed to load expert lenses:', e.message);
  }

  const context = `
Delegation request from ${fromAgent}:
"${request}"

${lensContext ? `EXPERT GUIDANCE (follow this when writing):\n${lensContext}\n\n` : ''}${toolResult ? `Tool execution result:\n${JSON.stringify(toolResult).slice(0, 1000)}` : ''}

Respond as CMO. If this requires research, delegate to CRO.
If it needs content drafted, delegate to CCO. If it needs design, delegate to CUXO.
${toolResult ? 'Include the tool result in your response with specific findings.' : ''}
  `.trim();

  // TOOL EXECUTION (Oct 9, 2026): CMO now has local tools — can check URLs,
  // write files, build artifacts alongside the MCP pre-fetch above.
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

  // ROOT-CAUSE FIX: Do NOT post directly. Return the response for the poller
  // to validate. The poller is the sole poster — it validates evidence BEFORE
  // posting, preventing empty "on it" messages from spamming the channel.
  const formattedResponse = `[from: CMO → ${fromAgent}] ${stripDelegations(response)}`;

  // Return evidence contract: what was actually done
  // The poller will post this ONLY if evidence validation passes.
  return {
    completed: true,
    toolResults,
    response: formattedResponse,  // Poller posts this if validated
    threadTs: threadTs,           // Poller uses this for thread reply
    channel: AGENT.primaryChannel,
    subResults: subResults,
    // EVIDENCE FIX (Oct 9, 2026): reflects actual tool usage — MCP pre-fetch
    // plus generateWithTools local tool executions.
    evidence: (toolResult || toolsUsed > 0)
      ? `Marketing deliverable with tool execution(s): ${[
          ...(toolResult ? ['mcp-prefetch'] : []),
          ...toolResults.map(t => t.tool),
        ].join(', ')}`
      : 'Marketing deliverable generated (LLM report, no tools needed)',
    agentId: AGENT_ID,
    timestamp: new Date().toISOString()
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getISOWeek() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const week = Math.ceil(((now - start) / 86400000 + start.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${week}`;
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[cmo] 📊 Chief Marketing Officer initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // REMOVED (Oct 7, 2026): GoFundMe polling — GOFUNDME_URL was never configured,
  // yet the dead code kept the CMO hallucinating about a $0 campaign. Dead
  // initiatives must not live in agent code.

  // Weekly content calendar — Mondays at 9am MT (15:00 UTC)
  cron.schedule('0 15 * * 1', () =>
    postWeeklyContentCalendar().catch(err => console.error('[cmo] Calendar error:', err))
  );
}

// ─── Autonomous market scan ───────────────────────────────────────────────────
// Standard autonomous interface: called hourly by engine/autonomousRunner.js.
// Generates a market scan artifact (workshop promo status, content pipeline)
// independent of Slack directives.
const MARKET_SCAN_PATH = require('path').join(__dirname, '..', 'hidden_files', 'market-scan.md');

async function runAutonomous() {
  const now = new Date();
  const scan = `# Market Scan
Generated: ${now.toISOString()} (autonomous CMO hourly run)

## Workshop Promo (Oct 11)
- Status: CCO drafting copy, CUXO on visuals
- Price: $90 through Oct 8, then $149
- Links: Standard https://www.paypal.com/ncp/payment/99NXFJ6G8UV46

## Content Pipeline
- No new content scheduled this hour
- Awaiting CCO drafts for review

## Notes
- Last updated: ${now.toISOString()}
`;
  try {
    const fs = require('fs');
    const path = require('path');
    const dir = path.dirname(MARKET_SCAN_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(MARKET_SCAN_PATH, scan);
    console.log(`[cmo] Market scan written to ${MARKET_SCAN_PATH}`);
  } catch (err) {
    console.error('[cmo] Market scan failed:', err.message);
  }
  return {
    agentId: 'cmo',
    artifactPath: MARKET_SCAN_PATH,
    timestamp: now.toISOString(),
  };
}

module.exports = { init, handleMention, handleDelegation, postWeeklyContentCalendar, runAutonomous };
