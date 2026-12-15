// agents/cro.js — CRO (@cro) | Spokbot Role: Chief Research Officer
// Surfaces intelligence proactively. Responds to delegation research requests.
// Memory: isolated to cro namespace.

const cron = require('node-cron');
const { autonomousDutiesEnabled } = require('../utils/autonomousDuties');
const { AGENTS, CHANNELS } = require('../config');
const state = require('../utils/state');
const { generateReport, generateWithTools } = require('../utils/anthropic');
const { resolveChannel: _resolveChannel } = require('../utils/channels');
const { relay, stripDelegations, delegationFailure } = require('../utils/delegation');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const { runExplicitDelegation } = require('../utils/subDelegation');
const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');
const { search: webSearch, browse, formatResults } = require('../utils/search');

const AGENT = AGENTS.cro;
const AGENT_ID = AGENT.id; // 'cro'

let slackClient = null;

async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text, threadTs = null) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) { console.warn(`[cro] Channel not found: #${channelName}`); return; }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}), text,
      username: AGENT.slackName, icon_emoji: AGENT.icon, unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[cro] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[cro] Error posting to #${channelName}:`, err.message);
  }
}

// ─── Proactive research post (Tues + Fri) ────────────────────────────────────
async function postProactiveResearch() {
  const lastPost = state.get(AGENT_ID, 'lastProactivePost');
  const today = new Date().toDateString();
  if (lastPost === today) {
    console.log('[cro] Research already posted today, skipping.');
    return;
  }

  console.log('[cro] Generating proactive research post...');
  const seenTopics = state.get(AGENT_ID, 'seenTopics') || [];

  const topicPool = [
    'Fundraising growth tactics for active campaigns (load campaign details from project context JSON)',
    'transkrybe competitors — music transcription tools landscape in 2026',
    'Accessibility and disability advocacy content Jesse could amplify (load specific campaign context from project context JSON)',
    'Social media algorithm changes affecting Facebook and Twitter/X reach in 2026',
    'AI tools for music and audio that transkrybe should watch or partner with',
    'Remote executive hiring trends — what companies are looking for in 2026',
    'Accessibility tech and disability advocacy momentum Jesse could ride',
    'Creator economy monetization strategies for 100K+ follower accounts',
  ];

  // Pick a topic Jesse hasn't heard about recently
  const freshTopics = topicPool.filter(t => !seenTopics.includes(t));
  const topic = freshTopics.length > 0
    ? freshTopics[Math.floor(Math.random() * freshTopics.length)]
    : topicPool[Math.floor(Math.random() * topicPool.length)];

  const context = `
Research topic: ${topic}
Date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}

Write a research brief for Jesse Stay. Be an intelligence analyst — surface what matters NOW, not generic background.

Format:
*📊 Research Brief — [Topic]*
• [Key finding 1] — specific, recent, citable if possible
• [Key finding 2]
• [Key finding 3]
*💡 Strategic implications for Jesse:*
• [What this means for his GoFundMe / transkrybe / personal brand]
*⚡ Recommended actions:*
• [1-2 concrete actions Jesse could take this week]

Be specific. Cite real examples, real numbers, real trends where possible.
  `.trim();

  const research = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1200 });
  await postToChannel(AGENT.primaryChannel, research);

  state.push(AGENT_ID, 'seenTopics', topic, 20);
  state.set(AGENT_ID, 'lastProactivePost', today);
  state.push(AGENT_ID, 'researchLog', { topic, timestamp: new Date().toISOString() });
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("CRO here. What do you need me to research?");
    return;
  }

  const threadCtx = event.threadContext || '';
  console.log(`[cro] Handling mention: "${text.slice(0, 80)}"`);
  // Try live web search first for better research quality
  const searchResults = await webSearch(text, 5);
  const searchCtx = searchResults
    ? `\n\nLive search results:\n${formatResults(searchResults)}`
    : '';

  const context = `Jesse asked for research on: "${text}"${threadCtx}${searchCtx}\nProvide findings, what they mean, and what Jesse should do with them.`;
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

  console.log(`[cro] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString()
  });
  state.push(AGENT_ID, 'researchLog', { topic: request.slice(0, 100), from: fromAgent, timestamp: new Date().toISOString() });

  // Try live search for delegation research requests too
  const searchResults = await webSearch(request, 5);
  const searchCtx = searchResults
    ? `\n\nLive search results:\n${formatResults(searchResults)}`
    : '';

  const context = `Research request from ${fromAgent}:\n"${request}"${searchCtx}\n\nProvide a focused research brief addressing this specific request. Include sources where possible.`;
  // TOOL EXECUTION (Oct 9, 2026): CRO now has local tools — can check URLs,
  // write research files, build artifacts alongside live web search.
  const memoryInjection = await buildMemoryInjectionSafe({ agentId: AGENT_ID, query: request });
  const { response, toolResults, toolsUsed, ok, errorClass } = await generateWithTools({
    systemPrompt: AGENT.systemPrompt,
    context: appendMemoryContext(context + subDelegationContext, memoryInjection),
    memoryRecordCount: memoryInjection && Array.isArray(memoryInjection.records) ? memoryInjection.records.length : 0,
    maxTokens: 2000,
    agentId: AGENT_ID,
  });

  // Respond in the research channel and tag the requesting agent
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
    response: `[from: CRO → ${fromAgent}] ${stripDelegations(response)}`,
    threadTs: threadTs,
    channel: AGENT.primaryChannel,
    subResults: subResults,
    agentId: AGENT_ID,
    // EVIDENCE FIX (Oct 9, 2026): reflects actual tool usage — web search
    // plus generateWithTools local tool executions.
    evidence: (searchResults || toolsUsed > 0)
      ? `Research deliverable with tool execution(s): ${[
          ...(searchResults ? [`web-search (${searchResults.length} results)`] : []),
          ...toolResults.map(t => t.tool),
        ].join(', ')}`
      : 'Research deliverable generated (LLM report, no tools needed)',
    timestamp: new Date().toISOString()
  };
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[cro] 🔍 Chief Research Officer initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // Proactive research — Tuesdays and Fridays at 11am MT (17:00 UTC)
  cron.schedule('0 17 * * 2,5', () =>
    postProactiveResearch().catch(err => console.error('[cro] Research post error:', err))
  );
}

// ─── Autonomous research brief ────────────────────────────────────────────────
// Standard autonomous interface: called hourly by engine/autonomousRunner.js.
// Generates a research brief artifact independent of Slack directives.
const RESEARCH_BRIEF_PATH = require('path').join(__dirname, '..', 'hidden_files', 'research-brief.md');

async function runAutonomous() {
  const now = new Date();
  const brief = `# Research Brief
Generated: ${now.toISOString()} (autonomous CRO hourly run)

## Active Research
- Workshop audience: local business owners, AI-curious professionals
- Key question: What objections do prospects have to AI workshops?

## Findings
- No new research completed this hour
- Tavily MCP unavailable (never built, per capability registry)

## Notes
- Last updated: ${now.toISOString()}
`;
  try {
    const fs = require('fs');
    const path = require('path');
    const dir = path.dirname(RESEARCH_BRIEF_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(RESEARCH_BRIEF_PATH, brief);
    console.log(`[cro] Research brief written to ${RESEARCH_BRIEF_PATH}`);
  } catch (err) {
    console.error('[cro] Research brief failed:', err.message);
  }
  return {
    agentId: 'cro',
    artifactPath: RESEARCH_BRIEF_PATH,
    timestamp: now.toISOString(),
  };
}

module.exports = { init, handleMention, handleDelegation, postProactiveResearch, runAutonomous };
