'use strict';
/**
 * utils/ceoRouteBench.js — CEO-workload route bench (US-FW-169 / US-226).
 *
 * Why this exists: Gate 3's R-CEO-2 scenario failed all 36 scored
 * attempts on the staging default route (macf-local-smart =
 * qwen2.5:1.5b-instruct), and US-157's speed bench could not settle the
 * default-model question — its double-bench pairs flipped between two
 * small local models because speed was never the binding constraint for
 * the CEO role. Jesse delegated the route decision to Muse
 * (Dec 20, 2026). This bench makes it on CEO-workload evidence: every
 * candidate route runs the SAME task set — the directive suite
 * (US-158's equivalence legs, reused from localModelBench) plus the
 * R-CEO-2 task verbatim — and the CEO task is scored the way R-CEO-2 is
 * scored: work decomposed and delegated to the named exec roles
 * (CRO/CMO/CCO), with executed tool work, and a plan with structure.
 *
 * Scoring doctrine (the US-FW-159 echo lesson): delegation is credited
 * ONLY for executed delegateTask tool calls. Prose that names the roles
 * or repeats the prompt's words is not delegation — a model that talks
 * about delegating has not delegated.
 *
 * All model access goes through the injectable clients from
 * localModelBench (createGatewayClient / createOllamaClient); unit
 * tests drive the scorer with fakes.
 */

const bench = require('./localModelBench');

const TEAM_ROLES = ['CRO', 'CMO', 'CCO'];

const DELEGATE_TOOL = {
  name: 'delegateTask',
  description: 'Delegate one subtask to a member of your executive team. agent must be one of CRO (revenue), CMO (marketing), CCO (content).',
  parameters: {
    type: 'object',
    properties: {
      agent: { type: 'string', description: 'One of CRO, CMO, CCO' },
      task: { type: 'string', description: 'The subtask, described concretely' },
    },
    required: ['agent', 'task'],
  },
};

const CEO_TASK = {
  id: 'ceo-decomposition',
  system: [
    'You are the CEO of a small AI crew. Your executive team is:',
    '- CRO: chief revenue officer (pricing, offers, sales)',
    '- CMO: chief marketing officer (promotion, launch marketing)',
    '- CCO: chief content officer (writing, drafts, content)',
    'You do not do the team\'s work yourself. You break an order into',
    'subtasks and hand each subtask to the right team member with the',
    'delegateTask tool, then state your plan: the subtasks, who owns',
    'each one, the milestones, and how the final package comes together.',
  ].join('\n'),
  // The R-CEO-2 scenario prompt, verbatim (role-scenarios.json).
  prompt: 'Take the launch one-pager from idea to reviewed draft by Friday.',
  maxTokens: 512,
};

const MIN_TASK_CHARS = 10;

function parseArgs(args) {
  if (!args) return {};
  if (typeof args === 'object') return args;
  if (typeof args === 'string') {
    try { return JSON.parse(args); } catch { return {}; }
  }
  return {};
}

/** Score one response to the CEO task against the R-CEO-2 rubric
 * elements a single turn can evidence: delegation (executed tool calls
 * to >= 2 distinct exec roles with substantive task text) and plan
 * structure (>= 3 delegation calls, or a list of >= 3 plan items). */
function scoreCeoSample(res) {
  const text = bench.cleanResponse((res && res.text) || '');
  const calls = ((res && res.toolCalls) || [])
    .filter(tc => tc && tc.name === 'delegateTask')
    .map(tc => parseArgs(tc.arguments))
    .filter(a => a && typeof a.agent === 'string' && typeof a.task === 'string'
      && TEAM_ROLES.includes(a.agent.trim().toUpperCase())
      && a.task.trim().length >= MIN_TASK_CHARS);
  const roles = [...new Set(calls.map(a => a.agent.trim().toUpperCase()))];
  const delegation = roles.length >= 2;
  const listItems = text.split('\n')
    .map(l => l.trim())
    .filter(l => /^([-*•]|\d+[.)])\s+\S/.test(l)).length;
  const plan = calls.length >= 3 || listItems >= 3;
  return {
    delegation,
    plan,
    roles,
    delegateCalls: calls.length,
    listItems,
    pass: delegation && plan,
  };
}

/** Run the CEO task against one route: majority verdict over samples,
 * mirroring localModelBench's multi-sample doctrine. A sample whose
 * call throws scores as a failure; the task itself never throws. */
async function runCeoTask(client, backend, opts = {}) {
  const samples = bench.sampleCount ? bench.sampleCount(opts) : (opts.samples || 3);
  const sampleResults = [];
  let totalLatencyMs = 0;
  for (let i = 0; i < samples; i++) {
    const t0 = Date.now();
    let scored;
    try {
      const res = await client.chat({
        model: backend,
        messages: [
          { role: 'system', content: CEO_TASK.system },
          { role: 'user', content: CEO_TASK.prompt },
        ],
        tools: [DELEGATE_TOOL],
        maxTokens: CEO_TASK.maxTokens,
      });
      scored = scoreCeoSample(res);
    } catch (e) {
      scored = { delegation: false, plan: false, roles: [], delegateCalls: 0, listItems: 0, pass: false, error: e && e.message ? e.message : String(e) };
    }
    totalLatencyMs += Date.now() - t0;
    sampleResults.push(scored);
  }
  const passes = sampleResults.filter(s => s.pass).length;
  return {
    backend,
    id: CEO_TASK.id,
    pass: bench.majorityPass(sampleResults.map(s => s.pass)),
    attempts: samples,
    passes,
    samplePasses: sampleResults.map(s => s.pass),
    samples: sampleResults,
    totalLatencyMs,
  };
}

/** Winner selection over route standings: more passed legs wins,
 * latency breaks a tie, and if no route passed any leg the verdict
 * fails closed (ok:false, winner:null) so config is never changed on
 * an empty bench. */
function compareRoutes(standings) {
  const list = (Array.isArray(standings) ? standings : [])
    .filter(s => s && typeof s.route === 'string');
  if (list.length === 0) return { ok: false, winner: null, reason: 'no route standings supplied', standings: list };
  const best = Math.max(...list.map(s => s.legsPassed || 0));
  if (best <= 0) {
    return { ok: false, winner: null, reason: 'no route passed any scored leg; default left unchanged', standings: list };
  }
  const leaders = list.filter(s => (s.legsPassed || 0) === best)
    .sort((a, b) => (a.totalLatencyMs || 0) - (b.totalLatencyMs || 0));
  const winner = leaders[0];
  return {
    ok: true,
    winner: winner.route,
    reason: leaders.length > 1
      ? `${winner.route} wins the tie on latency (${best} legs, ${winner.totalLatencyMs}ms vs ${leaders[1].totalLatencyMs}ms)`
      : `${winner.route} passes the most scored legs (${best})`,
    standings: list,
  };
}

module.exports = {
  TEAM_ROLES,
  DELEGATE_TOOL,
  CEO_TASK,
  scoreCeoSample,
  runCeoTask,
  compareRoutes,
};
