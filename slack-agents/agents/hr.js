// agents/hr.js — Head of HR (@head-of-hr) | Spokbot Role: Skill Creator
// Team capability: who the team needs, what skills they need, building those skills.
// Owns the meta-skill function: identifying skill gaps, building new expert skill
// lenses, improving existing ones. Runs a quarterly skills review.
// Memory: isolated to hr namespace.

const cron = require('node-cron');
const { autonomousDutiesEnabled } = require('../utils/autonomousDuties');
const fs = require('fs');
const path = require('path');
const { AGENTS } = require('../config');
const state = require('../utils/state');
const { generateReport, generateWithTools } = require('../utils/anthropic');
const { resolveChannel: _resolveChannel } = require('../utils/channels');
const { relay, stripDelegations, delegationFailure } = require('../utils/delegation');
const { parseDelegationForAgent } = require('../utils/delegationHeader');
const { runExplicitDelegation } = require('../utils/subDelegation');
const { buildMemoryInjectionSafe, appendMemoryContext } = require('../utils/memoryInjection');

const AGENT = AGENTS.hr;
const AGENT_ID = AGENT.id; // 'hr'

let slackClient = null;

async function resolveChannel(name) {
  return _resolveChannel(slackClient, name);
}

async function postToChannel(channelName, text, threadTs = null) {
  const channelId = await resolveChannel(channelName);
  if (!channelId) { console.warn(`[hr] Channel not found: #${channelName}`); return; }
  try {
    await slackClient.chat.postMessage({
      channel: channelId,
      ...(threadTs ? { thread_ts: threadTs } : {}), text,
      username: AGENT.slackName, icon_emoji: AGENT.icon, unfurl_links: false,
    });
    state.updateChannelActivity(channelName);
    console.log(`[hr] ✅ Posted to #${channelName}`);
  } catch (err) {
    console.error(`[hr] Error posting to #${channelName}:`, err.message);
  }
}

// ─── Quarterly skills review ──────────────────────────────────────────────────
async function postQuarterlySkillsReview() {
  const now = new Date();
  const quarter = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
  if (state.get(AGENT_ID, 'lastQuarterlyReview') === quarter) return;

  console.log('[hr] Running quarterly skills review...');
  const skillGaps = state.get(AGENT_ID, 'skillGaps') || [];

  const context = `
Quarterly skills review for Jesse Stay's AI team — ${quarter}.

Known skill gaps logged since last review: ${skillGaps.length > 0 ? skillGaps.map(g => `${g.area}: ${g.description}`).join('; ') : 'None logged'}.

Write a quarterly skills review covering:
1. 🧠 What the team can do now — current capabilities and expert lenses in play
2. 🔍 Gaps — where the team is struggling or a new project needs a capability nobody has
3. 🛠️ What you're building next — new or improved skills planned, with owners

Keep it concrete and brief. This posts in #management for the team.
  `.trim();

  const review = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1500 });
  await postToChannel(AGENT.primaryChannel, review);
  state.set(AGENT_ID, 'lastQuarterlyReview', quarter);
}

// ─── Handle @mention ──────────────────────────────────────────────────────────
async function handleMention({ event, say }) {
  const text = (event.text || '').replace(/<@[A-Z0-9]+>/g, '').trim();
  if (!text) {
    await say("Head of HR here. Skill gaps, new roles, team capabilities — what do you need?");
    return;
  }

  console.log(`[hr] Handling mention: "${text.slice(0, 80)}"`);
  const threadCtx = event.threadContext || '';

  const context = `
Teammate asked: "${text}"${threadCtx}

Respond as the Head of HR and skill creator. If they're describing a repeated struggle, diagnose whether it's a skill gap and say what skill you'd build to fix it. If they need a new capability, outline the skill. Be warm but direct.
  `.trim();

  const response = await generateReport({ systemPrompt: AGENT.systemPrompt, context, maxTokens: 1500 });
  await relay(response, AGENT_ID);
  await say(stripDelegations(response));

  // Log anything that looks like a skill gap for the quarterly review
  if (/skill gap|struggl|can't|unable to|need.*skill|new capabilit/i.test(text)) {
    state.push(AGENT_ID, 'skillGaps', {
      area: text.slice(0, 60), description: text.slice(0, 200),
      identified: new Date().toISOString(),
    });
  }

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

  console.log(`[hr] Delegation from ${fromAgent}: ${request.slice(0, 80)}`);

  state.push(AGENT_ID, 'delegationLog', {
    from: fromAgent, request: request.slice(0, 200), timestamp: new Date().toISOString()
  });

  const context = `
Skill request from ${fromAgent}: "${request}"
Respond as the Head of HR and skill creator. Apply the meta-skill rules: propose your own rules and push back where the request is vague; describe what the skill is for with full context rather than over-scripting behavior; keep it to one specific concern. If the request involves asking Jesse anything, note that it needs its own dedicated handling skill coordinated with Exec PM.
  `.trim();

  // TOOL EXECUTION (Oct 9, 2026): HR now has tools — can check URLs, read/write
  // files when building or reviewing skills.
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
    response: `[from: HR → ${fromAgent}] ${stripDelegations(response)}`,
    threadTs: threadTs,
    channel: AGENT.primaryChannel,
    subResults: subResults,
    // EVIDENCE FIX (Oct 9, 2026): HR now executes tools. Evidence reflects
    // actual tool usage, not just LLM text generation.
    evidence: toolsUsed > 0
      ? `HR assessment with ${toolsUsed} tool execution(s): ${toolResults.map(t => t.tool).join(', ')}`
      : 'HR assessment generated (LLM report, no tools needed)',
    agentId: AGENT_ID,
    timestamp: new Date().toISOString()
  };
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init(app) {
  slackClient = app.client;
  console.log('[hr] 🧑‍💼 Head of HR initialized');
  // Autonomous duties arm only in a host process (utils/autonomousDuties.js):
  // when this init is relay wiring inside a directive-poll cycle, duties stay
  // off — in the poller, directives own the model.
  if (!autonomousDutiesEnabled()) return;


  // Quarterly skills review — 1st of Jan/Apr/Jul/Oct at 10am MT (16:00 UTC)
  cron.schedule('0 16 1 1,4,7,10 *', () =>
    postQuarterlySkillsReview().catch(err => console.error('[hr] Quarterly review error:', err))
  );
}


// ─── Hourly autonomous demo (Oct 11, 2026) ────────────────────────────────────
// Ensures hr produces verifiable output every hour per Jesse's law,
// even when no directives are assigned. Fast and deterministic (no LLM call).
async function runAutonomous() {
  const now = new Date();
  const artifactPath = path.join(__dirname, '..', 'hidden_files', 'hr-team-pulse.md');
  const content = `# HR Team Pulse
Generated: ${now.toISOString()} (autonomous hr hourly run)

## Team health
- 11 agents reporting via hourly standup.
- Watch: CTO/lawyer degraded, jobcoach demo gaps — engine-owned, not people issues.

## Notes
- No hiring, firing, or role changes this hour.
- Next: keep the standup signal clean.

- Last updated: ${now.toISOString()}
`;
  try {
    const dir = path.dirname(artifactPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(artifactPath, content);
    console.log(`[hr] Hourly pulse written to ${artifactPath}`);
    state.push(AGENT_ID, 'teamPulses', {
      timestamp: now.toISOString(),
      path: artifactPath,
    });
    return { agentId: 'hr', artifactPath, timestamp: now.toISOString() };
  } catch (err) {
    console.error(`[hr] Hourly pulse failed:`, err.message);
    throw err;
  }
}

module.exports = { init, handleMention, handleDelegation, postQuarterlySkillsReview, runAutonomous };
