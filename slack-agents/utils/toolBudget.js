'use strict';

/**
 * toolBudget.js — Phase 1 slice 3 (US-FW-038): a TOKEN budget for
 * the tool definitions attached to a generateWithTools turn.
 *
 * Why this exists (measured, Nov 21, 2026): slice 1's budgets were
 * derived from a ~4,500-token directive fixture holding the native
 * registry only. The LIVE directive payload is 8,194 tokens
 * (Ollama journal, repeatedly): the MCP definitions merged per run
 * by utils/mcpTools.buildMcpToolDefs carry a call-count budget but
 * no token budget, so a CTO turn ships the full JSON schemas of
 * every discovered tool on ~18 granted servers. At the staging
 * box's contended prompt-eval rate (5.9–10.5 tok/s) one such turn
 * needs 780–1,390s and dies at the 900s leg budget — battery A
 * dead-lettered with zero tool executions after ~50 minutes.
 *
 * The shaping contract:
 *  - Estimate the assembled payload (system + user + full defs).
 *    If it fits the budget, attachment is UNCHANGED (full mode) —
 *    this module returns null and the caller keeps legacy behavior.
 *  - If it does not fit, the turn attaches a small CORE in full
 *    (the file/web execution essentials) plus the loadToolSchema
 *    meta-tool, and every other granted tool is listed in a
 *    compact index appended to the system prompt. The index
 *    degrades through levels (full line -> short line -> name
 *    only -> truncated name list) until the estimate fits.
 *  - NO capability is deleted. Dispatch (runTool in
 *    utils/anthropic.js) always resolves against the FULL
 *    registry, so a deferred tool executes whether the model
 *    loads its schema first or calls it directly from the index
 *    line; executeTool/executeMcpTool validation, role gates and
 *    grant checks are untouched. Tools the index had to truncate
 *    away remain reachable via loadToolSchema search, which scans
 *    the full registry. A loadToolSchema call is harness
 *    plumbing: it is not recorded as executed tool work, so the
 *    #807 quality gate (local final answers need real tool work)
 *    is not weakened.
 *
 * Estimator: ceil(chars / 4). Calibrated against the slice-1
 * fixture — 20,507 chars of system+user+defs that Ollama measured
 * at 4,744 tokens (~4.32 chars/token) — the estimator reads it as
 * 5,128, i.e. ~8% conservative, so a payload that passes the
 * budget here passes it on the wire with margin.
 */

const CHARS_PER_TOKEN = 4;
const DEFAULT_BUDGET_TOKENS = 5000;
const LOAD_TOOL_NAME = 'loadToolSchema';

// The always-attached core: the tools the directive path's proven
// work shapes need on the first turn (write/read/list a file,
// verify a URL, fetch a page) plus the proven LANDING shapes from
// the 2026-11-21 mini-soak (Gate 1 Fix 3, 2026-11-26): post the
// result to a Slack channel (slackPost — mini-soak #4, where the
// CCO concluded it had no posting tool because slackPost sat
// behind loadToolSchema) and read + comment on the board task
// (vikunjaComment — mini-soak #5, where ExecPM improvised with
// file tools instead of engaging the tracker; the read tools stay
// indexed, the comment actuator is the landing shape).
// Core attachment is not a grant: executeTool's role gates still
// refuse ungranted agents. Everything else — the rest of the
// native registry and every MCP tool — is one schema load away.
const CORE_TOOLS = ['fileWrite', 'fileRead', 'fileList', 'urlCheck', 'webFetch', 'slackPost', 'vikunjaComment'];

function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / CHARS_PER_TOKEN);
}

/**
 * The turn budget in tokens. MACF_TOOL_PAYLOAD_BUDGET overrides;
 * 0 or a non-positive value disables shaping entirely.
 */
function budgetFromEnv() {
  const raw = process.env.MACF_TOOL_PAYLOAD_BUDGET;
  if (raw === undefined || raw === '') return DEFAULT_BUDGET_TOKENS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

function loadToolSchemaEntry() {
  return {
    description: 'Load the full argument schema for another granted tool. Indexed tools (see "Additional tools") are attached by name only: call with {name} to attach its schema for your next turn, or {search} to find tools by keyword. You may also call an indexed tool directly; loading is an aid, not a gate.',
    argsSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Exact tool name, e.g. "fileWrite" or "mcp_slack_slack_post_message".' },
        search: { type: 'string', description: 'Keyword matched against tool names and descriptions.' },
      },
      required: [],
      additionalProperties: false,
    },
    strict: false, // plain schema, like the MCP-backed entries
  };
}

function oneLine(text, max) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function argNames(entry) {
  const props = entry && entry.argsSchema && entry.argsSchema.properties;
  return props && typeof props === 'object' ? Object.keys(props) : [];
}

function indexLine(name, entry, level) {
  if (level >= 3) return `- ${name}`;
  if (level === 2) return `- ${name} — ${oneLine(entry && entry.description, 48)}`;
  const args = argNames(entry);
  return `- ${name} — ${oneLine(entry && entry.description, 80)}${args.length ? ` · args: ${args.join(', ')}` : ''}`;
}

const INDEX_HEADER = [
  '## Additional tools (schema index)',
  `The tools below are granted to you, but their full argument schemas are not attached to this turn (context budget). To use one: call ${LOAD_TOOL_NAME} with its exact name to load the full schema (attached for your next turn), call ${LOAD_TOOL_NAME} with a search keyword to find a tool, or call the tool directly with arguments matching its index line — every call is validated against the real schema and corrected if wrong.`,
].join('\n');

const indexTrailer = (unlisted) => `…and ${unlisted} more granted tools are not listed here (context budget) — call ${LOAD_TOOL_NAME} with a search keyword to find any tool by name or purpose.`;

/**
 * Decide the attachment shape for one run's toolbox.
 *
 * @param {object} toolbox  Full registry-shaped map (name -> entry),
 *   exactly what generateWithTools would attach unshaped.
 * @param {object} opts { budgetTokens, systemText, userText,
 *   serializeDefs } — serializeDefs(subsetToolbox) -> string is
 *   injected by the caller (utils/anthropic.js owns the OpenAI /
 *   Anthropic def builders), keeping this module format-agnostic.
 * @returns {null|object} null when the full attachment fits (or
 *   shaping is disabled); otherwise { mode:'shaped', indexLevel,
 *   coreNames, deferredNames, indexText, estimate, fullEstimate,
 *   attachedToolbox(expanded:Set<string>) -> subsetToolbox }.
 */
function createToolShaping(toolbox, { budgetTokens, systemText, userText, serializeDefs } = {}) {
  if (!toolbox || typeof serializeDefs !== 'function') return null;
  if (!budgetTokens || budgetTokens <= 0) return null;
  const names = Object.keys(toolbox);
  if (!names.length) return null;

  const fixedTokens = estimateTokens(systemText) + estimateTokens(userText);
  const fullEstimate = fixedTokens + estimateTokens(serializeDefs(toolbox));
  if (fullEstimate <= budgetTokens) return null;

  const coreNames = CORE_TOOLS.filter((n) => toolbox[n]);
  const deferredNames = names.filter((n) => !coreNames.includes(n));
  const coreSubset = {};
  for (const n of coreNames) coreSubset[n] = toolbox[n];
  coreSubset[LOAD_TOOL_NAME] = loadToolSchemaEntry();
  const coreTokens = estimateTokens(serializeDefs(coreSubset));

  let indexLevel = 1;
  let indexText = '';
  let estimate = Infinity;
  for (const level of [1, 2, 3]) {
    const body = deferredNames.map((n) => indexLine(n, toolbox[n], level)).join('\n');
    const candidate = `${INDEX_HEADER}\n${body}`;
    const candidateEstimate = fixedTokens + coreTokens + estimateTokens(candidate);
    indexLevel = level;
    indexText = candidate;
    estimate = candidateEstimate;
    if (candidateEstimate <= budgetTokens) break;
  }
  if (estimate > budgetTokens) {
    // Level 4: even name-only lines overflow (hundreds of tools).
    // Truncate the list to the token allowance and say so in the
    // index; the unlisted tools stay reachable via search, which
    // scans the full registry (resolveLoad below).
    indexLevel = 4;
    const trailer = indexTrailer(deferredNames.length);
    const allowanceChars = Math.max(
      0,
      (budgetTokens - fixedTokens - coreTokens - estimateTokens(`${INDEX_HEADER}\n${trailer}`)) * CHARS_PER_TOKEN,
    );
    const lines = [];
    let used = 0;
    let listed = 0;
    for (const n of deferredNames) {
      const line = `- ${n}`;
      if (used + line.length + 1 > allowanceChars) break;
      lines.push(line);
      used += line.length + 1;
      listed++;
    }
    const unlisted = deferredNames.length - listed;
    indexText = `${INDEX_HEADER}\n${lines.join('\n')}\n${indexTrailer(unlisted)}`;
    estimate = fixedTokens + coreTokens + estimateTokens(indexText);
  }

  return {
    mode: 'shaped',
    indexLevel,
    coreNames,
    deferredNames,
    indexText,
    estimate,
    fullEstimate,
    // US-FW-140 / US-218: the over-budget state is REPORTED, not
    // silent. It is defined exactly as the story states it: the
    // fixed text (system + user) plus the core tool definitions
    // alone exceed the budget — the state no index truncation can
    // fix (level 4 can only shrink the index). The caller
    // (generateWithTools) refuses such a turn fast with errorClass
    // 'payload_over_budget' instead of burning model route
    // timeouts. fixedTokens exposes the fixed-text share so the
    // caller and logs can name the cause. (Defining it by the
    // final estimate instead would misclassify ordinary shaped
    // turns whose index is truncatable — the US-FW-038 e2e suite
    // caught exactly that during this implementation.)
    overBudget: fixedTokens + coreTokens > budgetTokens,
    fixedTokens,
    attachedToolbox(expanded) {
      const out = { ...coreSubset };
      for (const n of expanded || []) {
        if (n !== LOAD_TOOL_NAME && toolbox[n]) out[n] = toolbox[n];
      }
      return out;
    },
  };
}

/**
 * Resolve one loadToolSchema call against the full registry.
 * Returns { expandedName, result } — expandedName is the tool the
 * caller should attach in full from the next turn (null when the
 * call loaded nothing). The result object is what the model sees
 * as the tool result.
 */
function resolveLoad(toolbox, args = {}) {
  const name = typeof args.name === 'string' ? args.name.trim() : '';
  const search = typeof args.search === 'string' ? args.search.trim() : '';
  if (name && toolbox && toolbox[name]) {
    const entry = toolbox[name];
    return {
      expandedName: name,
      result: {
        ok: true,
        tool: LOAD_TOOL_NAME,
        name,
        note: `The full schema for ${name} is now attached — call ${name} on your next turn with arguments matching it.`,
        schema: {
          description: entry.description,
          argsSchema: entry.argsSchema || { type: 'object', properties: {}, required: [] },
        },
      },
    };
  }
  if (search) {
    const q = search.toLowerCase();
    const matches = Object.entries(toolbox || {})
      .filter(([n, e]) => n.toLowerCase().includes(q) || String((e && e.description) || '').toLowerCase().includes(q))
      .slice(0, 20)
      .map(([n, e]) => ({ name: n, description: oneLine(e && e.description, 100) }));
    return {
      expandedName: null,
      result: {
        ok: true,
        tool: LOAD_TOOL_NAME,
        search,
        matches,
        note: matches.length
          ? `Call ${LOAD_TOOL_NAME} with an exact name to load its full schema.`
          : 'No tools matched that search — try a different keyword.',
      },
    };
  }
  return {
    expandedName: null,
    result: {
      ok: false,
      tool: LOAD_TOOL_NAME,
      errorClass: 'invalid_input',
      error: name
        ? `No tool named "${name}" is granted in this run. Call ${LOAD_TOOL_NAME} with {search: "keyword"} to find the right tool.`
        : `Pass exactly one of {name} (exact tool name) or {search} (keyword).`,
    },
  };
}

module.exports = {
  estimateTokens,
  budgetFromEnv,
  createToolShaping,
  resolveLoad,
  loadToolSchemaEntry,
  CORE_TOOLS,
  LOAD_TOOL_NAME,
  DEFAULT_BUDGET_TOKENS,
};
