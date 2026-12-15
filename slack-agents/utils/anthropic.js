// utils/anthropic.js — Anthropic SDK wrapper with tiered model selection
//
// Model tiers (overridable via env vars):
//   QUICK_MODEL  — haiku  — fast replies, proactive posts, simple Q&A
//   SMART_MODEL  — sonnet — complex reasoning, delegations, legal/financial
//   BEST_MODEL   — opus   — reserved for future use; not used by default
//
// Cost comparison (per 1M tokens, input/output):
//   haiku-4-5:   $0.25 / $1.25   (~60x cheaper than opus)
//   sonnet-4-6:  $3.00 / $15.00  (~5x cheaper than opus)
//   opus-4-6:    $15.00 / $75.00 (only when explicitly requested)
//
// Default strategy: haiku for everything; sonnet for complex tasks where
// quality matters. Pass model:'smart' or model:'best' to override.

const Anthropic = require('@anthropic-ai/sdk');
// LiteLLM gateway fallback: when this host holds no direct provider key,
// route through the desktop gateway (budget-first routing is CEO policy).
const litellm = require('./litellm');
// US-FW-070 / US-150: tool results are untrusted data, never instructions —
// every tool-result injection site below wraps its result with this guard.
const { wrapToolResultAsData } = require('./toolContentGuard');

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Model tiers — now from config/models.yaml via modelRouter.
// Edit config/models.yaml to switch models. Env vars still override for
// quick testing: ANTHROPIC_QUICK_MODEL, ANTHROPIC_SMART_MODEL, ANTHROPIC_BEST_MODEL.
const { getModelForTier } = require('./modelRouter');

const QUICK_MODEL  = process.env.ANTHROPIC_QUICK_MODEL  || getModelForTier('quick');
const SMART_MODEL  = process.env.ANTHROPIC_SMART_MODEL  || getModelForTier('smart');
const BEST_MODEL   = process.env.ANTHROPIC_BEST_MODEL   || getModelForTier('best');

// Default to haiku — fast and cheap. 95% of agent responses don't need more.
const DEFAULT_MODEL = QUICK_MODEL;

// Resolve shorthand tier names to actual model IDs
function resolveModel(model) {
  if (!model || model === 'quick')  return QUICK_MODEL;
  if (model === 'smart')            return SMART_MODEL;
  if (model === 'best')             return BEST_MODEL;
  return model; // pass-through if already a full model ID
}

// ─── Directive context assembly (Phase 4, US-FW-042 / US-FW-043) ────
//
// FILE-SEARCH DISCIPLINE (US-FW-042): battery C (Phase 3 slice 1)
// burned 3 of its 4 model rounds guessing filenames that did not
// exist (fileRead "status.txt", "task_status.txt") while the real
// artifacts sat in the sandbox under other names. A missed first
// lookup must be followed by a search, never a second guess.
const FILE_SEARCH_DISCIPLINE = 'If a file or result named in the task is not found on your first lookup, search for it with fileList or fileFind before trying another name — never guess a second filename blind. If a search finds nothing, say plainly that you could not locate it.';

// CONCISE EXPERIMENT (US-FW-043): staging-only flag. Phase 3
// measured decode (~2.24 tok/s under the cap) as the directive
// latency driver, with round 1 of battery A generating 1,041
// tokens. MACF_DIRECTIVE_CONCISE=1 tightens the instruction and
// caps generation tokens so the effect can be MEASURED against
// the Phase 3 baseline; defaults are unchanged with the flag off.
const CONCISE_DIRECTIVE_ADDENDUM = 'Concise mode: keep tool-call turns free of prose — emit the tool call only — and keep the final reply to at most three short sentences.';
const DEFAULT_CONCISE_MAX_TOKENS = 500;

function directiveConciseEnabled() {
  return process.env.MACF_DIRECTIVE_CONCISE === '1';
}

function clampDirectiveMaxTokens(maxTokens) {
  if (!directiveConciseEnabled()) return maxTokens;
  const cap = Number(process.env.MACF_DIRECTIVE_CONCISE_MAX_TOKENS);
  const limit = Number.isFinite(cap) && cap > 0 ? cap : DEFAULT_CONCISE_MAX_TOKENS;
  return Math.min(maxTokens, limit);
}

// The user-turn context every tool-loop delegation runs with.
// Extracted from generateWithTools so the discipline sentences
// above are pinned by tests (engine/tests/file-find.test.js,
// engine/tests/directive-concise.test.js) instead of living as an
// untested inline template.
function buildNativeContext(context, { concise = directiveConciseEnabled() } = {}) {
  let text = `Task: ${context}\n\nYou have tools available on the native tool channel. Call them when the task needs real output (files, verified links). ${FILE_SEARCH_DISCIPLINE} When the work is done, write your final answer directly in plain prose — never write tool calls or tool results as text. Be concise. No thinking-process narration.`;
  if (concise) text += `\n\n${CONCISE_DIRECTIVE_ADDENDUM}`;
  return text;
}

/**
 * Core chat function.
 * @param {object} options
 * @param {string} options.systemPrompt
 * @param {string} options.userMessage
 * @param {string} [options.model]      — 'quick' | 'smart' | 'best' | full model ID
 * @param {number} [options.maxTokens]
 * @returns {Promise<string>}
 */
async function chat({ systemPrompt, userMessage, model = DEFAULT_MODEL, maxTokens = 1024 }) {
  // No direct provider key on this host → fall through to the LiteLLM
  // gateway (desktop, budget-first tiers). This is what takes the VM engine
  // out of watch mode.
  if (!process.env.ANTHROPIC_API_KEY && litellm.isConfigured()) {
    return litellm.chat({ systemPrompt, userMessage, model, maxTokens });
  }
  const resolvedModel = resolveModel(model);
  try {
    const response = await client.messages.create({
      model: resolvedModel,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userMessage },
      ],
    });
    return response.content[0].text;
  } catch (err) {
    console.error(`[anthropic] API error (${resolvedModel}):`, err.message);
    throw err;
  }
}

/**
 * Short proactive post — haiku is perfect here.
 * Used for cron-triggered channel updates, alerts, summaries.
 */
async function generateProactivePost({ systemPrompt, context, maxTokens = 400 }) {
  const { DEAD_TOPIC_PATTERNS } = require('./agentBase');
  const text = await chat({
    systemPrompt,
    userMessage: `Write a short, natural Slack message based on this context. Sound like a real person talking to their CEO — plain text, conversational, no bold headers, no bullet walls. Brief and direct.

Context: ${context}`,
    model: 'quick',
    maxTokens,
  });
  // DEAD-TOPIC GUARD (Oct 7, 2026): block proactive posts that reference
  // dead initiatives or hallucinated names. Returns null = do not post.
  for (const { pattern, topic } of DEAD_TOPIC_PATTERNS) {
    if (pattern.test(text)) {
      console.log(`[anthropic] Proactive post blocked: references dead topic "${topic}". Not posting.`);
      return null;
    }
  }
  return text;
}

/**
 * Full response/report — uses 'smart' (sonnet) for complex reasoning.
 * Used for handleMention, handleDelegation, analysis tasks.
 * maxTokens capped at 1200 to keep costs predictable; agents should be concise.
 */
async function generateReport({ systemPrompt, context, maxTokens = 1200, model = 'smart', skipEvidence = false }) {
  const { EVIDENCE_REQUIREMENT, DEMO_STANDARD } = require('./agentBase');
  // EVIDENCE GATE (Oct 7, 2026): every deliverable must carry verifiable
  // evidence. Appended automatically — no per-agent prompt patching needed.
  // Pass skipEvidence: true only for internal reasoning never posted.
  // DEMO STANDARD (Oct 9, 2026 — Jesse: "No link, not a demo"): every demo
  // must follow the clickable format. Appended automatically.
  const evidenceBlock = skipEvidence ? '' : `\n\n${EVIDENCE_REQUIREMENT}\n\n${DEMO_STANDARD}`;
  return chat({
    systemPrompt,
    userMessage: `Respond based on this context. Write like a person talking to their CEO — short paragraphs, plain sentences, no bold headers everywhere, no bullet-point lists unless you're genuinely listing 5+ discrete items that need separation. No emoji in the message body. Sound like yourself, not a report generator. Be direct and specific. Keep it under 300 words unless the task genuinely requires more detail.

Context: ${context}${evidenceBlock}`,
    model,
    maxTokens,
  });
}

/**
 * Tool-calling machinery (Oct 12, 2026 — Vikunja #724 + amendment).
 *
 * Design: docs/code-enforced-tool-use-design.md (Pillars 1/3/4) and the
 * Oct 12 13:43 amendment (constrained decoding + native tool calling).
 *
 * Route policy:
 *  - Where the route supports the provider's NATIVE tool_call channel,
 *    generateWithTools uses it: tool definitions go out as JSON Schema and
 *    calls/results travel on the structured channel. The direct Anthropic
 *    route uses the SDK's tool_use blocks; the LiteLLM gateway route uses
 *    chatTurn's OpenAI-style tools.
 *  - Text-protocol emulation ([TOOL: ...] lines parsed from prose) is a
 *    LEGACY FALLBACK only, engaged when the route has no native channel
 *    (detected: gateway rejects tools, failover reports toolsDropped, or no
 *    native-capable client). Every emulation run is explicitly FLAGGED —
 *    result.toolCallingMode === 'text-emulation', a console warning, and a
 *    persisted toolRoutes state record — never silent.
 *  - Out-of-schema calls cannot execute on ANY route: executeTool validates
 *    against the per-tool argsSchema and returns a structured correction,
 *    which the loop feeds back on the same channel. Repeating the identical
 *    violation short-circuits the attempt (ok:false, 'invalid_input').
 *  - A final turn containing UNEXECUTED tool-call syntax (the Oct 12
 *    production break: role-played calls + fabricated "[Tool result: ...]"
 *    queued as deliverables for tasks 230/711/271/234/235) is a failed
 *    attempt: the loop re-enters with a correction, and persistent
 *    role-play returns ok:false, errorClass 'invalid_deliverable'. Such
 *    text is never returned as a deliverable.
 */

// JSON Schema parameters object for a registry tool.
function schemaParams(tool) {
  const s = tool.argsSchema || { type: 'object', properties: {}, required: [] };
  return {
    type: 'object',
    properties: s.properties || {},
    required: s.required || [],
    additionalProperties: s.additionalProperties !== false,
  };
}

/**
 * Strict-mode schema normalization (M2, Vikunja #771): OpenAI strict
 * tool calling requires additionalProperties:false and EVERY property
 * listed in required. Originally-optional properties become nullable
 * (type widened with 'null') so the model can still omit them by
 * passing null. Recurses into nested objects. Never mutates the input.
 */
function normalizeStrictSchema(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  const out = JSON.parse(JSON.stringify(schema));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    // A node's type may already have been widened to ['object', 'null']
    // by the time recursion reaches it — treat that as object-like too.
    const isObjectLike = node.type === 'object' || (Array.isArray(node.type) && node.type.includes('object'));
    if (isObjectLike && node.properties && typeof node.properties === 'object') {
      const keys = Object.keys(node.properties);
      const origRequired = new Set(Array.isArray(node.required) ? node.required : []);
      node.additionalProperties = false;
      node.required = keys;
      for (const key of keys) {
        const prop = node.properties[key];
        if (!origRequired.has(key) && prop && typeof prop === 'object' && prop.type) {
          if (typeof prop.type === 'string' && prop.type !== 'null') prop.type = [prop.type, 'null'];
          else if (Array.isArray(prop.type) && !prop.type.includes('null')) prop.type = [...prop.type, 'null'];
        }
        walk(prop);
      }
    }
    if (node.items) walk(node.items);
  };
  walk(out);
  return out;
}

function openAiToolDefs(TOOLS) {
  return Object.entries(TOOLS).map(([name, t]) => ({
    type: 'function',
    // M2: native strict tool calling — the provider enforces the schema
    // at generation time on the OpenAI-format route. Entries flagged
    // strict:false (MCP-backed tools, #807 US-P2.5) keep their server
    // schema as-is — arbitrary JSON Schema cannot be strict-forced.
    function: t.strict === false
      ? { name, description: t.description, strict: false, parameters: schemaParams(t) }
      : { name, description: t.description, strict: true, parameters: normalizeStrictSchema(schemaParams(t)) },
  }));
}

function anthropicToolDefs(TOOLS) {
  return Object.entries(TOOLS).map(([name, t]) => ({
    name, description: t.description, input_schema: schemaParams(t),
  }));
}

// Tool-call syntax present in text but never executed. Returns a label or
// null. The pattern set lives HERE (generation-time loop integrity, code
// enforcement): the tool-usage auditor's text detectors were deleted in
// Phase 2 — telemetry no longer infers anything from prose.
const UNEXECUTED_CALL_PATTERNS = [
  /\[\s*(fileRead|fileWrite|fileList|urlCheck)\s*\(/,          // [fileRead(path='x')]
  /\[\s*(write|read|list|check)\s*\(\s*(?:path|url)\s*=/,      // [write(path='x')] — short-name dialect (live leak, Oct 14 v2 run)
  /\b(fileRead|fileWrite|fileList|urlCheck)\((?:path|url)\s*=/, // bare fileRead(path='x')
  /<\|tool_call/,                                                // leaked control tokens
  /<tool_call>\s*<function=[a-zA-Z]/,                             // XML function dialect: <tool_call><function=fileRead> (live leak, Nov 2, 2026 CCO batch run)
  /<function=[a-zA-Z][\w-]*>\s*<parameter=/,                     // same dialect without the <tool_call> wrapper
  /\[TOOL:\s*(fileRead|fileWrite|fileList|urlCheck)\]/,         // unexecuted [TOOL:] line
  /<\s*\/?\s*｜/,                                               // DeepSeek DSML fullwidth control token
  /tool\s*▁\s*calls?/i,                                        // tool▁call(s) marker
  /▁\s*(begin|end)\s*[｜|]/i,                                   // ▁begin｜ / ▁end｜ marker
  /｜\s*(invoke|parameter)\b/i,                                 // ｜invoke / ｜parameter tag
];

function findUnexecutedCallSyntax(text) {
  if (!text) return null;
  for (const re of UNEXECUTED_CALL_PATTERNS) {
    const m = text.match(re);
    if (m) return `tool-call text (${m[1] || 'control token'})`;
  }
  if (/\[Tool result:/i.test(text)) return 'fabricated tool result';
  return null;
}

// Extract a JSON value from a model's final text (bare JSON or fenced).
function parseDeliverableText(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return { value: JSON.parse(candidate) };
  } catch {
    return { value: null };
  }
}

function flagToolCallingMode(mode) {
  try {
    const st = require('./state');
    st.set('toolRoutes', 'lastMode', mode);
    st.set('toolRoutes', 'lastFlaggedAt', new Date().toISOString());
  } catch { /* fail-open */ }
  if (mode === 'text-emulation') {
    console.log('[generateWithTools] ROUTE FLAG: route has no native tool channel — TEXT EMULATION engaged (legacy fallback)');
  }
}

const ROLEPLAY_CORRECTION = (syntax) => `Your previous message contained ${syntax} that was NOT executed — no tool ran and any result shown in it does not exist. Either call a tool for real, or write your final answer in plain prose with no tool-call syntax and no fabricated tool results.`;

/**
 * Generate a report with tool execution capability (Oct 9, 2026; reworked
 * Oct 12, 2026 for #724 — see the machinery note above).
 *
 * Returns { response, toolResults, toolsUsed, toolCallingMode } on success,
 * or { ok: false, errorClass, response: null, toolResults, toolsUsed,
 * toolCallingMode } when the attempt fails structurally (repeated invalid
 * input, role-played deliverable). Callers must treat ok:false as a failed
 * attempt — never as a deliverable.
 */
async function generateWithTools({ systemPrompt, context, maxTokens = 2000, model = 'smart', maxToolRounds = 6, agentId = null, taskId = null, outputSchema = null, schemaName = null, runId = null, checkpointStore = null, memoryRecordCount = 0, evidenceRequired = undefined, orchestrationEvidenceCount = undefined, synthesisOnly = false }) {
  const { getToolDescriptions, executeTool, executeMcpTool, TOOLS } = require('./agentTools');
  const { EVIDENCE_REQUIREMENT, DEMO_STANDARD, EXECUTION_REQUIREMENT } = require('./agentBase');
  // #807 Phase 2 (US-P2.4): every delegation carries the execution
  // requirement — the harness must teach execution, not assessment.
  if (typeof systemPrompt === 'string' && systemPrompt && !systemPrompt.includes('EXECUTION REQUIREMENT')) {
    systemPrompt = `${systemPrompt}\n\n${EXECUTION_REQUIREMENT}`;
  }

  // #807 Phase 2 (US-P2.5): MCP wiring — the agent's granted MCP servers
  // (hands/grants.json) join the tool registry for this run. Discovery
  // failure degrades to the static registry; MCP is additive, never a
  // new way for a delegation to die.
  let toolbox = TOOLS;
  let mcpBudget = 0;
  let mcpCalls = 0;
  if (agentId) {
    try {
      const mcpTools = require('./mcpTools');
      const extra = await mcpTools.buildMcpToolDefs(agentId);
      if (extra && Object.keys(extra).length) {
        toolbox = { ...TOOLS, ...extra };
        mcpBudget = mcpTools.mcpBudgetFor(agentId);
      }
    } catch { /* static registry only */ }
  }

  // Phase 1 slice 3 (US-FW-038): payload-discipline state. The
  // shaping decision is computed once nativeContext exists (below);
  // runTool's loadToolSchema intercept and the native loops'
  // per-round def attachment close over these two.
  const toolBudget = require('./toolBudget');
  const expandedTools = new Set();
  let shaping = null;

  // Phase B (Vikunja #789): run-context fallback. Callers that own a
  // durable run (the directive-work workflow step; the poller's inline
  // fallback) open a run context instead of threading options through
  // every agent. Explicit options always win. The first call inside a
  // context claims the run ID for its agent; a nested call from a
  // different agent (a relay sub-delegation) derives its own
  // deterministic run ID so two conversations never share a checkpoint.
  let derivedLegRun = false;
  if (!runId || !checkpointStore) {
    try {
      const ctx = require('../engine/runContext').currentRunContext();
      if (ctx && ctx.runId) {
        if (!runId) {
          const me = agentId || 'agent';
          if (!ctx._claimedBy) { ctx._claimedBy = me; runId = ctx.runId; }
          else if (ctx._claimedBy === me) { runId = ctx.runId; }
          else { runId = `${ctx.runId}:${me}`; derivedLegRun = true; }
        }
        if (!checkpointStore && ctx.checkpointStore) checkpointStore = ctx.checkpointStore;
      }
    } catch { /* the context is an enhancement; its absence changes nothing */ }
  }

  // US-168 / US-FW-088: an evidence-required run (an action delegation,
  // marked by whoever opened the run context) may not finalize on a
  // text-only answer — the quality gate below consults this flag, so a
  // prose turn can no longer become a terminal evidence-free 'done'
  // checkpoint through the US-136 memory-answer exception. An explicit
  // option always wins; the context only supplies it.
  if (evidenceRequired === undefined) {
    evidenceRequired = false;
    try {
      const ctx = require('../engine/runContext').currentRunContext();
      if (ctx && ctx.evidenceRequired) evidenceRequired = true;
    } catch { /* the context is an enhancement; its absence changes nothing */ }
  }

  // US-176 / US-FW-096: the successful sub-work a coordinating
  // parent executed before this generation (counted by
  // utils/orchestrationEvidence.js at the agent layer). It feeds
  // the quality gate as orchestrationWorkCount and is recorded on
  // every checkpoint this run saves, so the terminal assessment
  // judges the same evidence. An explicit option wins; the run
  // context only supplies it. Non-numeric counts as zero.
  if (orchestrationEvidenceCount === undefined) {
    orchestrationEvidenceCount = 0;
    try {
      const ctx = require('../engine/runContext').currentRunContext();
      if (ctx && Number.isFinite(ctx.orchestrationEvidenceCount)) orchestrationEvidenceCount = ctx.orchestrationEvidenceCount;
    } catch { /* the context is an enhancement; its absence changes nothing */ }
  }
  const orchestrationCount = Number.isFinite(orchestrationEvidenceCount) ? orchestrationEvidenceCount : 0;

  const toolResults = [];
  const violations = new Map();
  // CEO BUILD 7 (Oct 22, 2026): run discipline — progress checkpoint,
  // final-correction escalation, failure salvage (utils/runDiscipline.js).
  const { createRunDiscipline, escalationMessage } = require('./runDiscipline');
  const discipline = createRunDiscipline({ maxToolRounds });
  let mode = null;

  // Typed deliverable (Pillar 3): when outputSchema is set, a candidate
  // final text must be a schema-valid JSON deliverable. One repair round
  // with the field-level validationErrors, then the attempt fails as
  // invalid_deliverable. Text is never pattern-matched into a pass.
  let deliverableStrikes = 0;
  function judgeDeliverable(text) {
    const { value } = parseDeliverableText(text);
    if (value === null) {
      return { ok: false, validationErrors: [{ path: '$', expected: `JSON deliverable${schemaName ? ` (${schemaName})` : ''}`, received: 'unparseable text' }] };
    }
    const { validate } = require('../engine/deliverableSchemas');
    const v = validate(outputSchema, value);
    if (!v.valid) return { ok: false, validationErrors: v.errors };
    return { ok: true, deliverable: value };
  }
  const deliverableCorrection = (errors) =>
    `Your final answer was not a valid deliverable. validationErrors: ${JSON.stringify(errors)}. Return ONLY the JSON deliverable object${schemaName ? ` matching schema ${schemaName}` : ''} — no prose, no markdown, no tool-call text.`;

  // Execute one tool call through the gateway choke point (validation +
  // receipts happen inside executeTool) and track repeated violations.
  async function runTool(toolName, args, toolCall) {
    // Phase 1 slice 3 (US-FW-038): the loadToolSchema meta-tool is
    // harness plumbing, resolved here against the FULL registry.
    // It is deliberately NOT recorded in toolResults: loading a
    // schema is not executed tool work, so the #807 quality gate
    // still requires a real tool call before a local route may
    // finalize. A successful load adds the tool's full def to the
    // attached set for the next turn (the native loops rebuild
    // their defs per round from expandedTools).
    if (toolName === toolBudget.LOAD_TOOL_NAME) {
      const res = toolBudget.resolveLoad(toolbox, args || {});
      if (res.expandedName) expandedTools.add(res.expandedName);
      return { result: res.result, repeatedViolation: false };
    }
    // #807 Phase 2 (US-P2.5): MCP-backed tools dispatch through
    // executeMcpTool (grant re-check + receipt inside); a hallucinated
    // mcp_ name that this agent was never offered fails as permission.
    let result;
    const entry = toolbox[toolName];
    if (toolCall && toolCall.argsParseError) {
      // #925 (Nov 2, 2026): the gateway flagged this call's arguments as
      // unparseable — a truncated oversized payload (see litellm
      // attemptOnce). Do NOT execute it with empty args: that produced a
      // misleading "missing required arguments" rejection the model could
      // not act on, and it retried the same oversized call until the run
      // died. Return an invalid_input correction that names the cause and
      // the remedy; the violation tracking below treats it like any other
      // correctable violation, so repeated oversized calls escalate and
      // fail instead of looping.
      result = {
        ok: false,
        errorClass: 'invalid_input',
        tool: toolName,
        error: `Your ${toolName} call was NOT executed: its arguments could not be parsed (${toolCall.argsParseError.rawBytes || 0} bytes received — the payload was almost certainly truncated because it was too large). Retry with a SMALLER payload: split large content across multiple calls (for example, one draft or section per fileWrite call, extending the file incrementally).`,
        correction: {
          expected: {},
          received: [],
          missing: ['parseable JSON arguments — the call was truncated; split the payload into smaller tool calls'],
          unknown: [],
          parseError: true,
        },
      };
    } else if (entry && entry.mcp) {
      if (mcpCalls >= mcpBudget) {
        result = { ok: false, error: `MCP call budget exhausted for this task (${mcpBudget})`, errorClass: 'budget', tool: toolName };
        toolResults.push({ tool: toolName, args, result });
        return { result, repeatedViolation: false };
      }
      mcpCalls++;
      result = await executeMcpTool(toolName, args, { agentId, taskId }, entry.mcp);
    } else if (typeof toolName === 'string' && toolName.startsWith('mcp_')) {
      result = { ok: false, error: `Tool ${toolName} is not granted to agent '${agentId || 'unknown'}'`, errorClass: 'permission', tool: toolName };
      toolResults.push({ tool: toolName, args, result });
      return { result, repeatedViolation: false };
    } else {
      result = await executeTool(toolName, args, { agentId, taskId });
    }
    toolResults.push({ tool: toolName, args, result });
    let repeatedViolation = false;
    let violationSig = null;
    if (result && !result.ok && result.errorClass === 'invalid_input' && result.correction) {
      const sig = `${toolName}|${(result.correction.received || []).join(',')}|${(result.correction.missing || []).join(',')}`;
      violationSig = sig;
      const n = (violations.get(sig) || 0) + 1;
      violations.set(sig, n);
      if (n >= 2) repeatedViolation = true;
    }
    discipline.observeTool(toolName, result);
    return { result, repeatedViolation, violationSig };
  }

  const finish = (extra) => ({ toolResults, toolsUsed: toolResults.length, toolCallingMode: mode, ...extra });
  const fail = (errorClass, extra = {}) => finish({ ok: false, errorClass, response: null, ...extra });
  const deliverableDone = (deliverable) => finish({
    response: deliverable.summary || JSON.stringify(deliverable),
    deliverable,
  });

  // ROUND-EXHAUSTION-WITH-WORK (Oct 21, 2026): the 'LLM returned empty
  // response after retries' error conflates two failure shapes.
  // (a) True empty-completion streaks — the model returned nothing; those
  // keep the throw (and the caller's failure strike) exactly as before.
  // (b) Round exhaustion — the agent spent its rounds doing VERIFIED tool
  // work and the final summary turn came back empty or was consumed by a
  // deliverable-judgement continuation (task #105, Oct 21 16:44Z: seven
  // first-attempt tool turns, 7 ok receipts, ~30s of the 240s step
  // deadline, then the throw + a failure strike for real work).
  // Shape (b) := this run banked >=1 successful tool receipt — a
  // toolResults entry with result.ok, the same signal engine/receipts.js
  // records as status 'ok' on every executeTool exit path. When the
  // predicate holds, return a distinctly-classed failure object
  // (errorClass 'round_exhausted_with_work', the established fail()
  // shape) instead of throwing, so callers can record the run WITHOUT a
  // failure strike. Zero ok receipts → returns null and the caller
  // throws exactly as before. NOTE: on a checkpoint resume, toolResults
  // includes the run's restored receipts — that is the same run's work
  // product, so it counts.
  const roundExhaustedWithWork = () => {
    const okReceipts = toolResults.filter(t => t && t.result && t.result.ok === true).length;
    if (okReceipts === 0) return null;
    console.log(`[generateWithTools] round exhaustion after verified tool work (${okReceipts} ok receipts / ${toolResults.length} tool calls) — classed round_exhausted_with_work, not an empty-streak failure`);
    return fail('round_exhausted_with_work', { roundExhaustedWithWork: true, okReceipts });
  };

  const nativeContext = buildNativeContext(context);
  // US-FW-043: the concise experiment clamps generation for the
  // whole delegation when its flag is on (identity otherwise).
  maxTokens = clampDirectiveMaxTokens(maxTokens);

  // Phase 1 slice 3 (US-FW-038): payload discipline. If the
  // assembled payload (system + user + FULL tool defs) exceeds the
  // token budget, attachment is shaped: the core tools plus
  // loadToolSchema in full, every other granted tool named in a
  // compact index appended to the system prompt. Dispatch is
  // unaffected — runTool always resolves against the full toolbox.
  // When shaping does not engage (shaping === null) the attachment
  // is byte-for-byte the legacy behavior.
  {
    const payloadBudget = toolBudget.budgetFromEnv();
    if (synthesisOnly) {
      // US-180 / US-FW-100: a synthesis-only generation attaches no
      // tools at all, so payload shaping (which exists to shape tool
      // attachment) does not engage.
      console.log('[generateWithTools] synthesisOnly: no tools attached or executed for this generation (US-180)');
    } else if (payloadBudget > 0) {
      shaping = toolBudget.createToolShaping(toolbox, {
        budgetTokens: payloadBudget,
        systemText: systemPrompt,
        userText: nativeContext,
        serializeDefs: (subset) => JSON.stringify(openAiToolDefs(subset)),
      });
      if (shaping) {
        // US-FW-140 / US-218: an over-budget shaping means the fixed
        // text plus core definitions alone exceed the budget — no
        // index truncation can make this turn fit. Refuse BEFORE any
        // model call with the classified payload_over_budget failure
        // instead of sending the payload and burning model-route
        // timeouts (re-run 32: CMO/CCO legs, 2 x 300s per leg, no
        // artifact written).
        if (shaping.overBudget) {
          console.log(`[generateWithTools] payload_over_budget: fixed text ${shaping.fixedTokens} tok + core definitions exceed budget ${payloadBudget} (shaped est ${shaping.estimate} tok) — refusing turn before any model call`);
          return fail('payload_over_budget', {
            error: `Payload over budget: fixed text ${shaping.fixedTokens} tokens plus core tool definitions exceed the ${payloadBudget}-token budget (shaped estimate ${shaping.estimate} tokens); the turn was refused before any model call.`,
            fixedTokens: shaping.fixedTokens,
            estimate: shaping.estimate,
            budgetTokens: payloadBudget,
          });
        }
        systemPrompt = `${systemPrompt}\n\n${shaping.indexText}`;
        console.log(`[generateWithTools] payload discipline: full attachment ~${shaping.fullEstimate} tok exceeds budget ${payloadBudget} — shaped mode (core ${shaping.coreNames.length} full + meta, ${shaping.deferredNames.length} indexed at level ${shaping.indexLevel}, est ${shaping.estimate} tok)`);
      }
    }
  }

  // ─── Step resilience (Oct 15, 2026 — Jesse's order) ──────────────────────
  // An empty or failed LLM step must not kill the whole delegation. All
  // progress (completed tool calls and their results) lives in `messages`
  // and in the receipts ledger, so retrying a step never redoes finished
  // work. Each step retries with escalating backoff until the delegation
  // deadline; after 2 failures at a step the history is compacted (old tool
  // results shrink to stubs) because smaller payloads survive the gateway's
  // empty-response streaks more often (Oct 15 diagnosis: small requests
  // succeeded while large multi-turn payloads emptied). If the deadline
  // passes, the loop fails the way it used to — and the directive poller's
  // dead-letter auto-requeue picks the work back up on a later cycle.
  const stepDeadlineMs = () => Number(process.env.MACF_STEP_DEADLINE_MS || 240000);
  const stepBackoffBaseMs = () => Number(process.env.MACF_STEP_BACKOFF_MS || 10000);
  // US-FW-080 / US-160 (Gate 3): empty-streak fail-fast at the STEP
  // boundary. A step whose model calls keep returning empty used to
  // retry until the step deadline and then requeue the whole
  // directive, burning all six lifetime attempts across sub-runs
  // (R-CEO-2 re-run 4). Now, at the exported streak cap the step
  // throws the structured non-retryable step failure (errorClass
  // no_result, stepFailure attached) so the parent run can finish
  // honestly in the same attempt. Below the cap the step-retry
  // behavior above is unchanged, and a successful turn resets the
  // streak. chatTurn's own leg rotation is NOT touched — it keeps
  // its rotate-then-all-models-failed contract.
  const stepPayloadBudget = require('./stepPayloadBudget');
  function emptyStreakError(step, consecutiveEmpties) {
    const failure = stepPayloadBudget.buildStepFailure({ step, consecutiveEmpties });
    const err = new Error(`LLM step ${step} failed fast: ${consecutiveEmpties} consecutive empty response(s) (empty_response_streak)`);
    err.errorClass = 'no_result';
    err.stepFailure = failure;
    return err;
  }
  const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));
  function compactMessages(messages) {
    let lastToolIdx = -1;
    messages.forEach((m, i) => { if (m.role === 'tool') lastToolIdx = i; });
    messages.forEach((m, i) => {
      if (m.role === 'tool' && i !== lastToolIdx && typeof m.content === 'string' && m.content.length > 600) {
        m.content = `${m.content.slice(0, 200)}…[compacted: tool result already executed and receipted]`;
      }
    });
  }

  // ─── Native loop: LiteLLM gateway route (OpenAI-style tools) ─────────────
  async function gatewayNativeLoop() {
    // Phase A checkpointing (US-A1/A2, Vikunja #789): when the caller
    // supplies a run ID + checkpoint store, this loop writes a checkpoint
    // after EVERY durability boundary — one completed LLM call, or one
    // completed tool batch (one expensive call per boundary, US-A1.5) —
    // and a fresh attempt RESUMES from the run's existing checkpoint
    // instead of restarting from the assignment text. A checkpoint that
    // fails validation is quarantined + recorded and the attempt starts
    // clean rather than wedging on corrupt state (US-A2.4). Without
    // runId/checkpointStore the loop behaves exactly as before.
    const checkpointing = !!(runId && checkpointStore &&
      typeof checkpointStore.saveCheckpoint === 'function' &&
      typeof checkpointStore.loadCheckpoint === 'function');
    // Phase D (US-D1.2, Vikunja #789): ONE stable session id for the whole
    // delegation, derived deterministically from its identity (run >
    // task > context seed). chatTurn turns it into cache breakpoints +
    // sticky routing; without it the wire format is unchanged.
    const cacheSessionBase = require('./promptCache').deriveSessionId({ agentId, taskId, runId, seed: context });
    let cacheSessionId = cacheSessionBase;
    // EMPTY-STREAK FIX (Oct 21, 2026): the derived id is stable for the
    // whole delegation — that is the point (cache locality + sticky
    // routing) — but it also means a delegation sticky-pinned to an
    // upstream instance that returns empties would retry on that same
    // pin until the step deadline (observed: workEngine task runs dying
    // on empty streaks while fresh directive runs/probes succeed; task
    // runs derive their session from the TASK id, so the pin is the
    // same on every run of the task, forever). When a step fails on
    // empties, rotate the session for the retry (:rotN suffix) so the
    // retry lands on a fresh instance. Healthy steps keep the stable
    // id untouched; chatTurn additionally rotates within a single call.
    let sessionRotations = 0;
    const rotateSessionAfterEmpty = () => {
      if (!cacheSessionBase) return;
      sessionRotations++;
      cacheSessionId = `${cacheSessionBase}:rot${sessionRotations}`;
      console.log(`[generateWithTools] rotating session after empty streak -> ${cacheSessionId}`);
    };
    let messages = [{ role: 'user', content: nativeContext }];
    let stepIndex = 0;
    const tokenTotals = { promptTokens: 0, completionTokens: 0 };
    if (checkpointing) {
      let existing = null;
      try { existing = await checkpointStore.loadCheckpoint(runId); } catch { existing = null; }
      // US-FW-102 / US-182: a sub-leg checkpoint that ends with an
      // assistant turn and carries no successful tool work is the
      // recorded shape of a gate-rejected text-only attempt —
      // resuming it replays the same answer into the same rejection
      // (R-CEO-2 re-run 19, cmo/cco legs). Quarantine it and start
      // the leg fresh. Parent (non-derived) runs are untouched.
      if (existing && derivedLegRun) {
        try {
          const { assessLegCheckpointResume } = require('./decompositionLegContract');
          if (assessLegCheckpointResume(existing) === 'restart-fresh') {
            console.log(`[generateWithTools] run ${runId} leg checkpoint is a gate-rejected text-only attempt — quarantining and restarting fresh (US-182)`);
            try { await checkpointStore.quarantineCheckpoint(runId, 'gate-rejected leg checkpoint with no successful tool work — restarting fresh (US-182)'); } catch { /* best-effort; the fresh start is not optional */ }
            existing = null;
          }
        } catch { /* the contract is an enhancement; its absence changes nothing */ }
      }
      if (existing) {
        const cpMod = require('./checkpointStore');
        const vRecord = cpMod.validateCheckpoint(existing);
        const vHistory = vRecord.valid ? cpMod.validateHistory(existing.messages) : { valid: false, errors: [] };
        if (vRecord.valid && vHistory.valid) {
          // US-165 / US-FW-085: shape the resume before the model sees it.
          // A terminal checkpoint is never re-driven — its recorded
          // outcome is the result. A non-terminal history ending in a
          // finished assistant turn gains a user continuation turn,
          // because handed over as-is it deterministically empties on
          // the local models (the conversation already looks complete).
          const guard = require('./checkpointResumeGuard');
          const assessment = guard.assessCheckpointResume(existing);
          let reExecuteTerminal = false;
          let reExecPlan = null;
          if (assessment === 'complete') {
            // US-167 / US-FW-087: only an evidence-backed terminal outcome
            // may be returned with no model call. An evidence-free terminal
            // checkpoint (recorded from an attempt with no successful tool
            // execution — R-CEO-2 re-run 11) is re-executed through the
            // resume shaping below instead of short-circuiting every retry.
            const terminalOutcome = guard.assessTerminalOutcome(existing);
            const recorded = typeof existing.response === 'string' ? existing.response : '';
            if (terminalOutcome === 'evidence-backed' && recorded.trim()) {
              console.log(`[generateWithTools] run ${runId} checkpoint is terminal (${existing.status}) — returning its recorded outcome, no model call`);
              const resumeTokens = cpMod.buildResumeState(existing).tokens;
              return { done: finish({ response: recorded, usage: { ...resumeTokens }, checkpointComplete: true }) };
            }
            if (terminalOutcome === 'evidence-free') {
              console.log(`[generateWithTools] run ${runId} checkpoint is terminal (${existing.status}) but its recorded outcome carries no evidence — re-executing instead of returning it (US-167)`);
              reExecuteTerminal = true;
              // US-168 / US-FW-088: an evidence-free checkpoint that
              // recorded NO tool work holds only the failed attempt's
              // own prose — resuming it replays the narration instead
              // of attempting the work (R-CEO-2 re-run 12). The plan
              // decides below: restart-clean skips the resume shaping;
              // resume-history (failed tool work recorded) keeps it.
              reExecPlan = guard.planTerminalReExecution(existing);
            } else {
              console.log(`[generateWithTools] run ${runId} checkpoint is terminal (${existing.status}) with no recorded outcome — failing without a model call`);
              return { failure: fail('no_result', { checkpointComplete: true, gateReason: 'terminal checkpoint resumed with no recorded outcome (US-165)' }) };
            }
          }
          if (reExecPlan === 'restart-clean') {
            // US-168 / US-FW-088: nothing was ever executed in the
            // recorded run, so its history carries only the failed
            // prose answer. Restart from the fresh task context
            // (messages/stepIndex/toolResults stay as initialized
            // above) instead of resuming that history.
            console.log(`[generateWithTools] run ${runId} evidence-free terminal checkpoint recorded no tool work — restarting clean instead of resuming its prose history (US-168)`);
            // The store's monotonic guard would otherwise refuse this
            // run's lower step indexes and keep the evidence-free
            // record in place; quarantine it (the US-165 validation
            // pattern) so the fresh attempt's checkpoints supersede it.
            try { await checkpointStore.quarantineCheckpoint(runId, 'evidence-free terminal checkpoint with no recorded tool work — restarting clean (US-168)'); } catch { /* best-effort; the fresh attempt proceeds either way */ }
          } else {
          const resume = cpMod.buildResumeState(existing);
          const historyEndsWithAssistant = Array.isArray(resume.messages) && resume.messages.length > 0 && resume.messages[resume.messages.length - 1].role === 'assistant';
          const needsContinuation = assessment === 'needs-continuation' || (reExecuteTerminal && historyEndsWithAssistant);
          if (needsContinuation && !reExecuteTerminal) {
            messages = guard.prepareResumeMessages(existing);
          } else if (needsContinuation && reExecuteTerminal) {
            // prepareResumeMessages returns null for terminal checkpoints,
            // so shape the re-execution history here: deep copy + the
            // US-165 continuation turn when it ends with an assistant turn.
            messages = JSON.parse(JSON.stringify(resume.messages));
            messages.push({ role: 'user', content: guard.CONTINUATION_TEXT });
          } else {
            messages = resume.messages;
          }
          if (needsContinuation) {
            console.log(`[generateWithTools] run ${runId} checkpoint history ends with an assistant turn — appended the US-165 continuation turn for resume`);
          }
          stepIndex = resume.stepIndex;
          tokenTotals.promptTokens = resume.tokens.promptTokens;
          tokenTotals.completionTokens = resume.tokens.completionTokens;
          if (resume.tokens.cachedTokens !== undefined) tokenTotals.cachedTokens = resume.tokens.cachedTokens;
          if (resume.tokens.cacheCreationTokens !== undefined) tokenTotals.cacheCreationTokens = resume.tokens.cacheCreationTokens;
          for (const tr of resume.toolResults) toolResults.push(tr);
          console.log(`[generateWithTools] resuming run ${runId} from checkpoint at step ${stepIndex}`);
          }
        } else {
          const reason = [...(vRecord.errors || []), ...(vHistory.errors || [])].join('; ') || 'invalid checkpoint';
          try { await checkpointStore.quarantineCheckpoint(runId, `checkpoint failed validation: ${reason}`); } catch { /* quarantine is recorded best-effort; the clean start is not optional */ }
          console.log(`[generateWithTools] checkpoint for run ${runId} failed validation (${reason}) — quarantined; starting clean`);
        }
      }
    }
    // One checkpoint write per durability boundary. A failed write aborts
    // the delegation as a checkpoint failure (US-A1.3): the run must
    // never continue silently uncheckpointed.
    async function saveCheckpoint(status, response) {
      if (!checkpointing) return;
      stepIndex += 1;
      try {
        await checkpointStore.saveCheckpoint(runId, {
          messages, stepIndex, toolResults,
          tokens: { ...tokenTotals }, status,
          orchestrationEvidenceCount: orchestrationCount,
          ...(response !== undefined ? { response } : {}),
        });
      } catch (e) {
        throw new Error(`checkpoint write failed for run ${runId} at step ${stepIndex}: ${e.message}`);
      }
    }
    let syntaxStrikes = 0;
    // #807 Phase 1 QUALITY GATE (US-P1.3): track which route answered each
    // turn. The local routes are the Ollama models (macf-local-smart =
    // qwen3:8b, the local-first profile's primary leg; macf-local =
    // qwen3.5:4b, macf-cheap = qwen2.5:3b) — the no-spend routes. A
    // run whose FINAL answer came from a local route may only finalize on
    // verifiable work: >=1 executed tool call, or a schema-valid typed
    // deliverable (judged above). A local text-only answer is no_result —
    // it requeues for a full-strength route, never a stamped completion.
    // KEEP IN SYNC with utils/litellm.js LOCAL_ROUTES (Phase 1 slice 2:
    // macf-local-smart was missing here, so the primary local leg's
    // text-only answers escaped this gate entirely during the soak).
    const LOCAL_ROUTES = new Set(['macf-local', 'macf-local-smart', 'macf-cheap']);
    const isLocalRoute = (r) => !!r && LOCAL_ROUTES.has(r);
    let lastRoute = null;
    const routeStamp = () => (isLocalRoute(lastRoute) ? { localRoute: true, answeredByRoute: lastRoute } : {});
    const deadline = Date.now() + stepDeadlineMs();
    for (let round = 0; round <= maxToolRounds; round++) {
      const wantTools = !synthesisOnly && round < maxToolRounds;
      // Phase 1 slice 3: defs are rebuilt per round so a tool whose
      // schema was loaded mid-run (loadToolSchema) joins the
      // attached set; unshaped runs attach the full toolbox as before.
      // US-180: synthesisOnly attaches no tool defs at all.
      const tools = synthesisOnly ? [] : (shaping ? openAiToolDefs(shaping.attachedToolbox(expandedTools)) : openAiToolDefs(toolbox));
      let turn;
      let stepFailures = 0;
      let emptyStreak = 0;
      for (;;) {
        try {
          turn = await litellm.chatTurn({
            systemPrompt, messages, model, maxTokens,
            ...(wantTools ? { tools } : {}),
            ...(cacheSessionId ? { sessionId: cacheSessionId } : {}),
          });
        } catch (err) {
          if (wantTools && /tools?\s+(are\s+)?not supported|tool calling (is )?not supported|functions?\s+(are\s+)?not supported/i.test(err.message || '')) {
            return { fallback: 'tools-unsupported' };
          }
          const retryable = /all models failed|empty/i.test(err.message || '');
          if (!retryable || Date.now() >= deadline) throw err;
          stepFailures++;
          if (/empty/i.test(err.message || '')) {
            rotateSessionAfterEmpty();
            // US-160: an error whose detail is empties is an empty
            // step outcome — count it toward the streak and fail the
            // step fast at the cap.
            emptyStreak++;
            if (stepPayloadBudget.emptyStreakDecision({ consecutiveEmpties: emptyStreak }) === 'fail_step') {
              console.log(`[generateWithTools] empty streak ${emptyStreak} at step ${round} — failing step fast (US-160) instead of retrying to the deadline`);
              throw emptyStreakError(round, emptyStreak);
            }
          }
          if (stepFailures === 2) compactMessages(messages);
          const wait = Math.min(stepBackoffBaseMs() * Math.pow(2, stepFailures - 1), 80000);
          console.log(`[generateWithTools] step failed (${String(err.message).slice(0, 100)}); step retry ${stepFailures} in ${wait}ms — completed work is preserved`);
          await sleepMs(wait);
          continue;
        }
        if (turn && turn.toolsDropped) return { fallback: 'tools-dropped' };
        const hasCalls = !!(turn && turn.toolCalls && turn.toolCalls.length > 0);
        if (turn && turn.text) discipline.observeText(turn.text);
        const hasText = !!(turn && turn.text);
        if (!hasCalls && !hasText && Date.now() < deadline) {
          // Empty turn: a failed STEP, not a spent round. Retry the step.
          stepFailures++;
          emptyStreak++;
          // US-160: at the streak cap the step fails fast with the
          // structured failure instead of retrying to the deadline.
          if (stepPayloadBudget.emptyStreakDecision({ consecutiveEmpties: emptyStreak }) === 'fail_step') {
            console.log(`[generateWithTools] empty streak ${emptyStreak} at step ${round} — failing step fast (US-160) instead of retrying to the deadline`);
            throw emptyStreakError(round, emptyStreak);
          }
          rotateSessionAfterEmpty();
          if (stepFailures === 2) compactMessages(messages);
          const wait = Math.min(stepBackoffBaseMs() * Math.pow(2, stepFailures - 1), 80000);
          console.log(`[generateWithTools] empty turn; step retry ${stepFailures} in ${wait}ms — completed work is preserved`);
          await sleepMs(wait);
          continue;
        }
        emptyStreak = 0; // US-160: a non-empty turn resets the streak (SPB-e)
        break;
      }
      if (turn && turn.route) lastRoute = turn.route;
      const calls = (turn && turn.toolCalls) || [];
      // Phase A (US-A1): the completed call's token usage accumulates
      // into the run's checkpoint token counters. Phase D: cached-token
      // counters accumulate too, lazily — the keys appear only when a
      // provider actually reported cache data (US-D2 measurement).
      if (turn && turn.usage) {
        tokenTotals.promptTokens += Number(turn.usage.promptTokens) || 0;
        tokenTotals.completionTokens += Number(turn.usage.completionTokens) || 0;
        if (turn.usage.cachedTokens !== undefined) {
          tokenTotals.cachedTokens = (tokenTotals.cachedTokens || 0) + (Number(turn.usage.cachedTokens) || 0);
        }
        if (turn.usage.cacheCreationTokens !== undefined) {
          tokenTotals.cacheCreationTokens = (tokenTotals.cacheCreationTokens || 0) + (Number(turn.usage.cacheCreationTokens) || 0);
        }
      }
      if (calls.length && synthesisOnly) {
        // US-180 / US-FW-100: the model attempted a tool call on a
        // synthesis-only generation (some routes return calls even
        // when none were offered). Execute NOTHING — no tool results
        // are banked and no side effect occurs — and steer the model
        // back to writing its final answer from the banked sub-work.
        console.log(`[generateWithTools] synthesisOnly: refused ${calls.length} attempted tool call(s) without executing (US-180)`);
        if (turn.text) messages.push({ role: 'assistant', content: turn.text });
        messages.push({ role: 'user', content: 'Tools are disabled for this generation: the delegated steps have already been executed by the sub-agent(s). Do not call any tool. Write your final answer now from the sub-work already done, naming who provided each result.' });
        await saveCheckpoint('running');
        continue;
      }
      if (calls.length) {
        messages.push({
          role: 'assistant',
          content: turn.text || null,
          tool_calls: calls.map((tc, i) => ({
            id: tc.id || `call_${round}_${i}`, type: 'function',
            function: { name: tc.toolName, arguments: JSON.stringify(tc.args || {}) },
          })),
        });
        // Durability boundary: the LLM call completed.
        await saveCheckpoint('running');
        let escalationNote = null;
        for (let i = 0; i < calls.length; i++) {
          const tc = calls[i];
          const id = tc.id || `call_${round}_${i}`;
          const { result, repeatedViolation, violationSig } = await runTool(tc.toolName, tc.args || {}, tc);
          messages.push({ role: 'tool', tool_call_id: id, content: wrapToolResultAsData(tc.toolName, JSON.stringify(result).slice(0, 2000)) });
          if (repeatedViolation) {
            // CEO BUILD 7: one final-correction round naming the exact
            // violated fields before invalid_input may end the run.
            if (discipline.escalationAvailable(violationSig)) {
              discipline.markEscalated(violationSig);
              escalationNote = escalationMessage(tc.toolName, result && result.correction);
              break;
            }
            await saveCheckpoint('running');
            return { failure: fail('invalid_input') };
          }
        }
        // Durability boundary: the tool batch completed — the checkpoint
        // now includes every tool result BEFORE the next LLM call (US-A1.2).
        await saveCheckpoint('running');
        // CEO BUILD 7: final-correction and progress-checkpoint notes ride
        // as user messages into the next turn.
        if (escalationNote) { messages.push({ role: 'user', content: escalationNote }); escalationNote = null; }
        if (discipline.steeringDue(round)) messages.push({ role: 'user', content: discipline.steeringText(round) });
        continue;
      }
      const text = (turn && turn.text) || '';
      if (!text) continue; // empty turn — spend a round; exhaustion handled after the loop
      if (outputSchema) {
        const j = judgeDeliverable(text);
        if (j.ok) {
          messages.push({ role: 'assistant', content: text });
          await saveCheckpoint('done', text);
          // Schema-valid deliverable = verifiable work: a local route may
          // finalize here, stamped with its provenance (US-P1.3).
          const d = deliverableDone(j.deliverable);
          return { done: { ...d, ...routeStamp() } };
        }
        deliverableStrikes++;
        if (deliverableStrikes >= 2) return { failure: fail('invalid_deliverable', { validationErrors: j.validationErrors }) };
        messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: deliverableCorrection(j.validationErrors) });
        await saveCheckpoint('running');
        continue;
      }
      const syntax = findUnexecutedCallSyntax(text);
      if (syntax) {
        syntaxStrikes++;
        if (syntaxStrikes >= 2) return { failure: fail('invalid_deliverable') };
        messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: ROLEPLAY_CORRECTION(syntax) });
        await saveCheckpoint('running');
        continue;
      }
      // #807 Phase 1 QUALITY GATE (US-P1.3): a local-route final answer
      // with zero executed tool work is NOT a completion. Fail it as
      // no_result so the dead-letter/requeue machinery retries the work
      // when a full-strength route is healthy again.
      // US-FW-098 (US-178): gate entry keys on SUCCESSFUL own tool
      // executions, not raw attempts — a failed-only list must reach
      // the evidence gate instead of bypassing US-168/US-176.
      const successfulToolWorkCount = toolResults.filter(t => t && t.result && t.result.ok === true).length;
      if (isLocalRoute(lastRoute) && successfulToolWorkCount === 0) {
        // US-FW-056 (US-136): an answer backed by memory records
        // injected into this generation (US-FW-055) has verifiable
        // provenance behind it — it is a memory answer, not a bare
        // no_result. The decision layer decides; anything it does
        // not allow keeps the #807 rejection exactly as before.
        const { decideTextOnlyAnswer } = require('./memoryAnswerGate');
        const gateDecision = decideTextOnlyAnswer({
          isLocalRoute: true, toolWorkCount: successfulToolWorkCount,
          memoryRecordCount, hasOutputSchema: !!outputSchema, text,
          evidenceRequired: !!evidenceRequired,
          orchestrationWorkCount: orchestrationCount,
        });
        if (!gateDecision.allow) {
          console.log(`[generateWithTools] quality gate: local route (${lastRoute}) text-only answer rejected as no_result — no executed tool work to verify`);
          return { failure: fail('no_result', { localRoute: true, answeredByRoute: lastRoute, gateReason: gateDecision.reason === 'evidence_required'
            ? 'local route final answer without executed tool work on an evidence-required (action) run — the memory-answer exception does not finalize action delegations (US-168)'
            : 'local route final answer without executed tool work or a schema-valid deliverable (#807 Phase 1 quality gate)' }) };
        }
        console.log(`[generateWithTools] quality gate: local route (${lastRoute}) text-only answer allowed as ${gateDecision.reason} — backed by ${memoryRecordCount} injected memory record(s)`);
      }
      messages.push({ role: 'assistant', content: text });
      // Final boundary: the completed delegation's last checkpoint is 'done'.
      await saveCheckpoint('done', text);
      // Phase D: the accumulated usage (incl. cached tokens when any were
      // reported) rides on the result so callers can record the run's
      // cache measurement without re-reading the checkpoint.
      return { done: finish({ response: text, usage: { ...tokenTotals }, ...routeStamp() }) };
    }
    // CEO BUILD (Oct 22, 2026): SYNTHESIS GUARANTEE (audit F3). Before a
    // run that banked verified tool work may fail as round-exhausted, it
    // gets ONE dedicated synthesis turn — compacted history, no tools,
    // an explicit write-the-final-answer instruction. The Oct 22 failure
    // shape was agents doing real research and returning nothing because
    // the last in-loop turn came back empty; banked work must always get
    // its summary attempt before the run is allowed to fail.
    const bankedOk = toolResults.filter(t => t && t.result && t.result.ok === true).length;
    // Deadline discipline: a synthesis attempt spends real time, so it is
    // only lawful while the step still has budget — a deadline-burned exit
    // (shape a) throws exactly as before, no extra call is made.
    if (bankedOk > 0 && Date.now() < deadline) {
      try {
        compactMessages(messages);
        messages.push({ role: 'user', content: 'You have finished your tool work for this task. Write your final answer NOW from the work already done: plain prose, no tool calls and no tool-call syntax, concise. State the concrete results — what you found, created, changed, or verified. If a step failed or information is missing, say exactly that instead of omitting it.' });
        const synth = await litellm.chatTurn({
          systemPrompt, messages, model, maxTokens,
          ...(cacheSessionId ? { sessionId: cacheSessionId } : {}),
        });
        const synthText = (synth && synth.text) || '';
        if (synthText.trim().length >= 20 && !findUnexecutedCallSyntax(synthText)) {
          // A schema-typed run may only finish on a schema-valid
          // deliverable — synthesized prose does not count (the #105
          // shape stays an honest exhaustion, never a stamped junk
          // deliverable).
          let deliverable = null;
          if (outputSchema) {
            const j = judgeDeliverable(synthText);
            if (!j.ok) {
              console.log('[generateWithTools] synthesis text is not a valid deliverable — falling through to exhaustion handling');
              throw new Error('synthesis-not-a-deliverable');
            }
            deliverable = j.deliverable;
          }
          if (synth && synth.route) lastRoute = synth.route;
          if (synth && synth.usage) {
            tokenTotals.promptTokens += Number(synth.usage.promptTokens) || 0;
            tokenTotals.completionTokens += Number(synth.usage.completionTokens) || 0;
          }
          messages.push({ role: 'assistant', content: synthText });
          await saveCheckpoint('done', synthText);
          console.log(`[generateWithTools] synthesis guarantee produced the final answer (${synthText.trim().length} chars) after round exhaustion with ${bankedOk} ok receipts`);
          if (deliverable) {
            const d = deliverableDone(deliverable);
            return { done: { ...d, synthesized: true, ...routeStamp() } };
          }
          return { done: finish({ response: synthText, usage: { ...tokenTotals }, synthesized: true, ...routeStamp() }) };
        }
        console.log(`[generateWithTools] synthesis attempt produced no usable text (${synthText.trim().length} chars) — falling through to exhaustion handling`);
      } catch (synthErr) {
        if (synthErr.message !== 'synthesis-not-a-deliverable') {
          console.log(`[generateWithTools] synthesis attempt failed (${String(synthErr.message).slice(0, 100)}) — falling through to exhaustion handling`);
        }
      }
    }

    // Loop exit = rounds spent. With verified work banked and the step
    // deadline NOT the cause, this is round exhaustion (shape b), not an
    // empty streak. A deadline-burned exit means step retries consumed
    // the budget on empties — shape (a) — and throws exactly as before.
    if (Date.now() < deadline) {
      const rex = roundExhaustedWithWork();
      if (rex) return { failure: rex };
    }
    { const e = new Error('LLM returned empty response after retries'); e.errorClass = 'no_result'; throw e; } // #807 US-P2.4: mid-exploration exhaustion is no_result, never a completion
  }

  // ─── Native loop: direct Anthropic SDK route (tool_use blocks) ───────────
  async function sdkNativeLoop() {
    const messages = [{ role: 'user', content: nativeContext }];
    let syntaxStrikes = 0;
    for (let round = 0; round <= maxToolRounds; round++) {
      const wantTools = !synthesisOnly && round < maxToolRounds;
      // Phase 1 slice 3: same per-round shaped attachment as the
      // gateway loop (see gatewayNativeLoop).
      // US-180: synthesisOnly attaches no tool defs at all.
      const tools = synthesisOnly ? [] : (shaping ? anthropicToolDefs(shaping.attachedToolbox(expandedTools)) : anthropicToolDefs(toolbox));
      const resp = await client.messages.create({
        model: resolveModel(model),
        max_tokens: maxTokens,
        system: systemPrompt,
        messages,
        ...(wantTools ? { tools } : {}),
      });
      const blocks = (resp && resp.content) || [];
      // Typed text blocks; an untyped block carrying a text string is also
      // accepted (the pre-#724 chat() read content[0].text unconditionally).
      const text = blocks
        .filter(b => b.type === 'text' || (b.type === undefined && typeof b.text === 'string'))
        .map(b => b.text).join('');
      discipline.observeText(text);
      const calls = blocks.filter(b => b.type === 'tool_use')
        .map(b => ({ id: b.id, toolName: b.name, args: b.input || {} }));
      if (calls.length && synthesisOnly) {
        // US-180 / US-FW-100: execute nothing on a synthesis-only
        // generation; steer back to a text final answer.
        console.log(`[generateWithTools] synthesisOnly: refused ${calls.length} attempted tool call(s) without executing (US-180)`);
        if (text) messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: 'Tools are disabled for this generation: the delegated steps have already been executed by the sub-agent(s). Do not call any tool. Write your final answer now from the sub-work already done, naming who provided each result.' });
        continue;
      }
      if (calls.length) {
        messages.push({ role: 'assistant', content: blocks });
        const resultBlocks = [];
        const batchNotes = [];
        for (const tc of calls) {
          const { result, repeatedViolation, violationSig } = await runTool(tc.toolName, tc.args);
          resultBlocks.push({ type: 'tool_result', tool_use_id: tc.id, content: wrapToolResultAsData(tc.toolName, JSON.stringify(result).slice(0, 2000)) });
          if (repeatedViolation) {
            // CEO BUILD 7: same final-correction contract as the gateway loop.
            if (discipline.escalationAvailable(violationSig)) {
              discipline.markEscalated(violationSig);
              batchNotes.push(escalationMessage(tc.toolName, result && result.correction));
              break;
            }
            return { failure: fail('invalid_input') };
          }
        }
        // CEO BUILD 7: steering rides as a text block on the same user turn.
        if (discipline.steeringDue(round)) batchNotes.push(discipline.steeringText(round));
        if (batchNotes.length) resultBlocks.push({ type: 'text', text: batchNotes.join('\n\n') });
        messages.push({ role: 'user', content: resultBlocks });
        continue;
      }
      if (!text) continue;
      if (outputSchema) {
        const j = judgeDeliverable(text);
        if (j.ok) return { done: deliverableDone(j.deliverable) };
        deliverableStrikes++;
        if (deliverableStrikes >= 2) return { failure: fail('invalid_deliverable', { validationErrors: j.validationErrors }) };
        messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: deliverableCorrection(j.validationErrors) });
        continue;
      }
      const syntax = findUnexecutedCallSyntax(text);
      if (syntax) {
        syntaxStrikes++;
        if (syntaxStrikes >= 2) return { failure: fail('invalid_deliverable') };
        messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: ROLEPLAY_CORRECTION(syntax) });
        continue;
      }
      return { done: finish({ response: text }) };
    }
    // Loop exit = rounds spent (this loop has no deadline machinery, so
    // exit is purely round exhaustion): same shape-(b) classification as
    // the gateway loop — verified work banked → distinct failure class,
    // no receipts → the throw below, exactly as before.
    const rex = roundExhaustedWithWork();
    if (rex) return { failure: rex };
    { const e = new Error('LLM returned empty response after retries'); e.errorClass = 'no_result'; throw e; } // #807 US-P2.4: mid-exploration exhaustion is no_result, never a completion
  }

  // ─── Text-emulation loop (legacy fallback, explicitly flagged) ───────────
  async function textEmulationLoop() {
    const toolDocs = getToolDescriptions();
    const simpleContext = `Task: ${context}\n\nYou have these tools: ${toolDocs.split('\n').slice(0, 10).join('\n')}\n\nTo use a tool, output exactly: [TOOL: toolName] {"arg": "value"}\nWhen done, write your answer directly. Be concise. No thinking process narration.`;
    let conversation = simpleContext;
    let syntaxStrikes = 0;

    // finalSummaryCall marks the post-rounds final-answer calls: an empty
    // there, after rounds of verified tool work, is round exhaustion
    // (shape b — see roundExhaustedWithWork), while an empty on a
    // mid-loop round call stays the call-level streak signal it is.
    async function chatWithRetry(opts, maxRetries = 2, finalSummaryCall = false) {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const resp = await chat(opts);
        if (resp && resp.trim().length > 0) return resp;
        if (attempt < maxRetries) await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
      }
      { const e = new Error('LLM returned empty response after retries'); e.errorClass = 'no_result'; if (finalSummaryCall) e.finalSummaryCall = true; throw e; } // #807 US-P2.4: mid-exploration exhaustion is no_result, never a completion
    }

    // Judge a candidate final answer. Returns 'retry' (correction fed back),
    // a failure object, { deliverable } for a valid typed output, or null
    // when a plain-text answer is acceptable (uncontracted work only).
    function judgeFinalText(text) {
      if (outputSchema) {
        const j = judgeDeliverable(text);
        if (j.ok) return { deliverable: j.deliverable };
        deliverableStrikes++;
        if (deliverableStrikes >= 2) return fail('invalid_deliverable', { validationErrors: j.validationErrors });
        conversation += `\n\n${deliverableCorrection(j.validationErrors)}`;
        return 'retry';
      }
      const syntax = findUnexecutedCallSyntax(text);
      if (!syntax) return null;
      syntaxStrikes++;
      if (syntaxStrikes >= 2) return fail('invalid_deliverable');
      conversation += `\n\n${ROLEPLAY_CORRECTION(syntax)}`;
      return 'retry';
    }

    for (let round = 0; round < maxToolRounds; round++) {
      const response = await chatWithRetry({
        systemPrompt: systemPrompt + '\n\nYou have tools available. Use them when the task needs real output, not just words.',
        userMessage: conversation,
        model,
        maxTokens,
      });

      // Parse tool calls — two legacy text formats:
      // Format 1 (instructed): [TOOL: name] {"arg": "value"}
      // Format 2 (native leak): <|tool_call_start|>[name(arg='value')]<|tool_call_end|>
      let toolName = null;
      let toolArgs = {};

      const fmt1 = response.match(/\[TOOL:\s*(\w+)\]\s*(\{[^}]*\})/);
      if (fmt1) {
        toolName = fmt1[1];
        try {
          toolArgs = JSON.parse(fmt1[2]);
        } catch {
          // TOOL AUDITOR (Oct 12, 2026 — #722): the model TRIED to call a tool
          // and couldn't format it. Record it the second it happens.
          try { require('../engine/toolUsageAuditor').recordMalformedCall({ tool: toolName, model }); } catch { /* fail-open */ }
          conversation += `\n\nTool call parse error for ${toolName} — invalid JSON. Try again with valid JSON or write your final response.`;
          continue;
        }
      } else {
        const fmt2 = response.match(/<\|tool_call_start\|>\s*\[(\w+)\(([^)]*)\)\]\s*<\|tool_call_end\|>/);
        if (fmt2) {
          toolName = fmt2[1];
          const argsStr = fmt2[2];
          const argRe = /(\w+)\s*=\s*(?:'([^']*)'|"([^"]*)"|([^,\)\s]+))/g;
          let m;
          while ((m = argRe.exec(argsStr)) !== null) {
            toolArgs[m[1]] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
          }
        }
      }

      if (!toolName) {
        const verdict = judgeFinalText(response);
        if (verdict === 'retry') continue;
        if (verdict && verdict.deliverable) return deliverableDone(verdict.deliverable);
        if (verdict) return verdict;
        return finish({ response });
      }

      if (synthesisOnly) {
        // US-180 / US-FW-100: a synthesis-only generation executes no
        // tools on any route, including this text-emulation fallback.
        console.log(`[generateWithTools] synthesisOnly: refused attempted tool call ${toolName} without executing (US-180)`);
        conversation += `\n\nTools are disabled for this generation: the delegated steps have already been executed by the sub-agent(s). Do not call any tool. Write your final response now from the sub-work already done, naming who provided each result.`;
        continue;
      }

      const { result, repeatedViolation } = await runTool(toolName, toolArgs);
      if (repeatedViolation) return fail('invalid_input');
      conversation += `\n\n[Your tool call: ${toolName}]\n${wrapToolResultAsData(toolName, JSON.stringify(result).slice(0, 2000))}\n\nContinue: use another tool if needed, or write your final response.`;
    }

    // Max rounds reached — get final response without tools.
    const { isGarbledOutput } = require('./delegation');
    const finalPrompt = `Context: ${context}\n\n${EVIDENCE_REQUIREMENT}\n\n${DEMO_STANDARD}\n\nTool results from your work:\n${toolResults.map(t => wrapToolResultAsData(t.tool, JSON.stringify(t.result).slice(0, 500))).join('\n')}\n\nWrite your final response now, incorporating the tool results above.\n\nDO NOT output any [TOOL:] lines or <|tool_call_start|> blocks. Your tools are done. Just write the professional response.`;
    let finalResponse;
    try {
      finalResponse = await chatWithRetry({
        systemPrompt,
        userMessage: finalPrompt,
        model,
        maxTokens,
      }, 2, true);

      // Typed path: the final answer must validate as a deliverable.
      if (outputSchema) {
        const j = judgeDeliverable(finalResponse);
        if (j.ok) return deliverableDone(j.deliverable);
        return fail('invalid_deliverable', { validationErrors: j.validationErrors });
      }

      // Unexecuted call syntax in the final answer is a failed attempt —
      // it is never stripped-and-shipped (that WAS the production bug).
      const syntax = findUnexecutedCallSyntax(finalResponse);
      if (syntax) return fail('invalid_deliverable');

      if (isGarbledOutput(finalResponse)) {
        finalResponse = await chatWithRetry({
          systemPrompt: systemPrompt + '\n\nCRITICAL: Your previous response was REJECTED for narrating your thinking process ("Here\'s a thinking process", numbered analysis steps, etc.). Respond AS the agent directly. No meta-commentary. No analysis steps. Just the professional output.',
          userMessage: conversation + '\n\nWrite your final response now. Direct output only — no thinking process narration.',
          model,
          maxTokens,
        }, 2, true);
        if (findUnexecutedCallSyntax(finalResponse)) return fail('invalid_deliverable');
      }
    } catch (e) {
      // The final summary turn came back empty. If the rounds banked
      // verified tool work, that is round exhaustion (shape b), not an
      // empty streak — return the distinct class; otherwise rethrow.
      if (e && e.finalSummaryCall) {
        const rex = roundExhaustedWithWork();
        if (rex) return rex;
      }
      throw e;
    }

    return finish({ response: finalResponse });
  }

  // ─── Route selection ─────────────────────────────────────────────────────
  const useSdk = !!process.env.ANTHROPIC_API_KEY;
  const gatewayNative = !useSdk && litellm.isConfigured() && typeof litellm.chatTurn === 'function';

  if (useSdk) {
    mode = 'native';
    flagToolCallingMode(mode);
    const out = await sdkNativeLoop();
    if (out.failure) { const salv = discipline.salvage(); if (salv) out.failure.salvage = salv; return out.failure; }
    return out.done;
  }
  if (gatewayNative) {
    mode = 'native';
    const out = await gatewayNativeLoop();
    if (out.fallback) {
      // Route lacks a working native channel — degrade EXPLICITLY.
      mode = 'text-emulation';
      flagToolCallingMode(mode);
      return textEmulationLoop();
    }
    flagToolCallingMode(mode);
    if (out.failure) { const salv = discipline.salvage(); if (salv) out.failure.salvage = salv; return out.failure; }
    return out.done;
  }
  mode = 'text-emulation';
  flagToolCallingMode(mode);
  return textEmulationLoop();
}

/**
 * generateStructured — the single typed model seam (Oct 12, 2026 — #724
 * Amendment A Layer 3; consumed by Phase 3 executors via ctx.generate).
 *
 * Asks the model for a value conforming to outputSchema and validates the
 * result locally, always. On the gateway route the schema also goes out as
 * a response_format json_schema so the provider enforces it at decode time
 * where supported (enforcement reported in the result). One correction
 * round with the field-level validationErrors, then invalid_deliverable.
 */
async function generateStructured({ systemPrompt, input, outputSchema, schemaName = null, model = 'smart', maxTokens = 1500 }) {
  const { validate } = require('../engine/deliverableSchemas');
  const schemaJson = JSON.stringify(outputSchema);
  let feedback = '';
  let lastErrors = [{ path: '$', expected: 'JSON deliverable', received: 'no attempt made' }];
  for (let attempt = 0; attempt < 2; attempt++) {
    const userMessage =
      `Input:\n${typeof input === 'string' ? input : JSON.stringify(input)}\n\n` +
      `Return ONLY a JSON object conforming to this schema${schemaName ? ` (${schemaName})` : ''}:\n${schemaJson}${feedback}`;
    let text = '';
    let enforcement = 'local-validation';
    if (!process.env.ANTHROPIC_API_KEY && litellm.isConfigured() && typeof litellm.chatTurn === 'function') {
      const turn = await litellm.chatTurn({
        systemPrompt, userMessage, model, maxTokens,
        responseFormat: {
          type: 'json_schema',
          json_schema: { name: (schemaName || 'deliverable').replace(/[^a-zA-Z0-9_-]/g, '_'), schema: outputSchema, strict: true },
        },
      });
      text = (turn && turn.text) || '';
      enforcement = 'gateway-json-schema+local-validation';
    } else {
      text = await chat({ systemPrompt, userMessage, model, maxTokens });
    }
    const { value } = parseDeliverableText(text);
    if (value !== null) {
      const v = validate(outputSchema, value);
      if (v.valid) return { ok: true, value, enforcement };
      lastErrors = v.errors;
    } else {
      lastErrors = [{ path: '$', expected: 'JSON deliverable', received: 'unparseable text' }];
    }
    feedback = `\n\nYour previous output was invalid. validationErrors: ${JSON.stringify(lastErrors)}. Return ONLY the corrected JSON object.`;
  }
  return { ok: false, errorClass: 'invalid_deliverable', validationErrors: lastErrors };
}

module.exports = { chat, generateProactivePost, generateReport, generateWithTools, generateStructured, findUnexecutedCallSyntax, openAiToolDefs, normalizeStrictSchema, buildNativeContext, directiveConciseEnabled, clampDirectiveMaxTokens, QUICK_MODEL, SMART_MODEL, BEST_MODEL,
  // True when this host can actually call the model: a direct provider key,
  // or the LiteLLM gateway path (desktop, budget-first). Hosts with neither
  // run the engine in watch mode: lock + board scan + Jesse-gated pings only.
  isConfigured: () => !!process.env.ANTHROPIC_API_KEY || litellm.isConfigured() };
