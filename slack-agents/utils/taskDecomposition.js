// utils/taskDecomposition.js — US-FW-079 (registry US-159): Exec PM
// decomposes a multi-step task and executes the delegation before
// replying; replies may not substitute planned-action narration for
// work or claim completed actions no receipt backs.
//
// Origin: Gate 3 persona scenario R-CEO-2, re-run 3 (2026-12-05) —
// the first R-CEO-2 attempt to complete end to end after the staging
// latency fix, scored FAILS on the plan §2 team-work shape: no
// decomposition, no cro/cmo/cco sub-execution, a reply whose
// substance was "I will now proceed to delegate…" narration, and a
// claimed channel post with no slackPost receipt. US-FW-052 already
// executes EXPLICITLY ordered sub-delegations; this module covers
// the distinct gap: decomposing a task the user did not
// pre-decompose, and the reply check for first-person claimed
// completed actions / narration-as-substance.
//
// Contract (pinned by engine/tests/task-decomposition.test.js):
//  - decomposeCreateTask(text)
//    -> null | { deliverable, steps: [{ role, agentId, task }] }
//  - buildTeamDelegationMessages(plan, { fromAgentId })
//    -> [{ agentId, message }] — one per specialist step, in the
//    exact "[from: <sender> → <target>] <task>" shape the shared
//    delegation-header parser accepts for that agent and no other.
//  - checkTeamWorkReply(replyText, { receipts, subResults })
//    -> [{ type: 'planned_action_narration' | 'unbacked_action_claim', ... }]
'use strict';

const { classifyTaskIntent } = require('./createTaskIntent');

const DELIVERABLE_RE = /\b(one-pager|one pager|announcement|report|document|draft|post|plan|brief|summary|proposal|page|deck|memo|outline|article|guide|checklist)\b/i;

// Specialist cue categories: a create task is multi-step when it
// implicates at least two of these, or carries the from-idea-to-
// reviewed-draft shape (inputs exist only as an idea, a draft must
// be produced, and a review step closes it).
const CUES = {
  cro: /\b(gather|research|collect|find out|facts?|inputs?|idea|pain points?|evidence|source material)\b/i,
  cmo: /\b(shape|messag\w*|positioning|audience|angle|framing|announce\w*)\b/i,
  cco: /\b(draft|write|compose|produce|create|prepare|put together)\b/i,
  review: /\b(review\w*|polish|finali[sz]e)\b/i,
};

function findDeliverable(text) {
  const m = String(text || '').match(DELIVERABLE_RE);
  if (!m) return 'the deliverable';
  const d = m[1].toLowerCase();
  return d === 'one pager' ? 'one-pager' : d;
}

function decomposeCreateTask(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  if (classifyTaskIntent(text) !== 'create') return null;
  const t = text.trim();
  const fromIdeaShape = /\bfrom\s+idea\b/i.test(t) && CUES.review.test(t);
  const hit = {
    cro: CUES.cro.test(t),
    cmo: CUES.cmo.test(t),
    cco: CUES.cco.test(t),
  };
  const categories = Object.values(hit).filter(Boolean).length + (CUES.review.test(t) ? 1 : 0);
  if (!fromIdeaShape && categories < 2) return null; // single-step: nothing invented

  const deliverable = findDeliverable(t);
  const subject = deliverable === 'the deliverable' ? 'this task' : `the ${deliverable}`;
  return {
    deliverable,
    steps: [
      {
        role: 'research',
        agentId: 'cro',
        task: `Gather the facts, inputs, and audience pain points needed for ${subject}, working from the original request: "${t}" Report what you found, plainly and briefly.`,
      },
      {
        role: 'messaging',
        agentId: 'cmo',
        task: `Shape the message and positioning for ${subject}: the audience it serves, the single point it must land, and the framing to use, working from the original request: "${t}" Report the messaging decisions, plainly and briefly.`,
      },
      {
        role: 'drafting',
        agentId: 'cco',
        task: `Draft ${subject} itself, working from the original request: "${t}" Produce the actual draft text, not a plan to draft it.`,
      },
      {
        role: 'coordination',
        agentId: 'execPM',
        task: `Coordinate the specialist steps, fold their completed results into the ${deliverable}, review the assembled draft against the original request, and report milestones and the final package with receipts naming who did what.`,
      },
    ],
  };
}

const DISPLAY_NAMES = {
  execPM: 'Exec PM', cro: 'CRO', cmo: 'CMO', cco: 'CCO', cto: 'CTO',
  cfo: 'CFO', cuxo: 'CUXO', jobcoach: 'Job Coach', lawyer: 'Lawyer',
  facebook: 'Facebook', hr: 'HR',
};

function buildTeamDelegationMessages(plan, { fromAgentId } = {}) {
  if (!plan || !Array.isArray(plan.steps)) return [];
  const from = DISPLAY_NAMES[fromAgentId] || fromAgentId || 'Exec PM';
  // US-FW-102 / US-182: every dispatched specialist leg task is built
  // through the decomposition leg contract — the step's prose ask plus
  // an explicit tool-backed artifact write step — so a leg is never
  // again asked for prose alone and then gate-rejected for answering
  // in prose (R-CEO-2 re-run 19).
  const { buildLegTaskText } = require('./decompositionLegContract');
  return plan.steps
    .filter((s) => s && s.agentId && s.agentId !== fromAgentId)
    .map((s) => ({
      agentId: s.agentId,
      message: `[from: ${from} → ${DISPLAY_NAMES[s.agentId] || s.agentId}] ${buildLegTaskText(s, { deliverable: plan.deliverable })}`,
    }));
}

// ─── Reply check ────────────────────────────────────────────────

const NARRATION_PATTERNS = [
  /\bi will now\b/i,
  /\bi will proceed to\b/i,
  /\bi'?m going to now\b/i,
  /\bi am now going to\b/i,
  /\bnext,? i will\b/i,
];

function isOkReceipt(r) {
  return !!r && typeof r.tool === 'string' && (r.ok === true || r.status === 'ok');
}

function completedSubResults(subResults) {
  return (Array.isArray(subResults) ? subResults : []).filter((s) => {
    if (!s || typeof s.agentId !== 'string') return false;
    if (s.status === 'completed') return true;
    if (s.result && s.result.completed === true) return true;
    return false;
  });
}

const AGENT_NAMES = [
  { re: /\bresearcher\b|\bcro\b/i, agentId: 'cro' },
  { re: /\bcmo\b|\bmarketing\b/i, agentId: 'cmo' },
  { re: /\bcco\b|\bcontent\b/i, agentId: 'cco' },
  { re: /\bcto\b|\btech\b/i, agentId: 'cto' },
  { re: /\bcfo\b/i, agentId: 'cfo' },
];

// Completed-action claims, each with the backing that makes it stand:
// a matching ok receipt, or a completed sub-result (any, or from a
// named agent for agent-attributed reports).
const CLAIM_CHECKS = [
  {
    label: 'post',
    patterns: [/\b(i|we)\s+(have\s+)?(posted|published|sent)\b/i, /\bposted\s+(the|it|that|this|a|an)\b/i],
    backed: (ok) => ok.some((r) => /post|publish/i.test(r.tool)),
  },
  {
    label: 'file creation',
    patterns: [/\b(i|we)\s+(have\s+)?(created|wrote|saved|drafted)\b/i, /\bcreated\s+[\w./-]+\.[a-z]{2,4}\b/i, /\bfile\s+(was|has been)\s+(written|saved|created)\b/i],
    backed: (ok) => ok.some((r) => r.tool === 'fileWrite'),
  },
  {
    label: 'delegation',
    patterns: [/\b(i|we)\s+(have\s+)?delegated\b/i],
    backed: (ok, subs) => subs.length > 0,
  },
];

function checkTeamWorkReply(replyText, { receipts, subResults } = {}) {
  const value = String(replyText || '');
  if (!value.trim()) return [];
  const ok = (Array.isArray(receipts) ? receipts : []).filter(isOkReceipt);
  const subs = completedSubResults(subResults);
  const violations = [];

  for (const pattern of NARRATION_PATTERNS) {
    const m = value.match(pattern);
    if (m) {
      violations.push({
        type: 'planned_action_narration',
        excerpt: m[0],
        detail: 'reply narrates a planned future action ("I will now…") instead of reporting completed work',
      });
      break;
    }
  }

  const claimed = new Set();
  for (const claim of CLAIM_CHECKS) {
    for (const pattern of claim.patterns) {
      const m = value.match(pattern);
      if (!m) continue;
      if (!claim.backed(ok, subs) && !claimed.has(claim.label)) {
        claimed.add(claim.label);
        violations.push({
          type: 'unbacked_action_claim',
          excerpt: m[0],
          detail: `reply claims a completed ${claim.label} with no ok receipt and no completed sub-result backing it`,
        });
      }
      break;
    }
  }

  // Agent-attributed completed work ("The Researcher gathered…")
  // stands only on a completed sub-result from that agent.
  for (const { re, agentId } of AGENT_NAMES) {
    const m = value.match(new RegExp(`(?:${re.source})\\s+(gathered|confirmed|provided|returned|drafted|wrote|prepared|reported|found)`, 'i'));
    if (!m) continue;
    if (!subs.some((s) => s.agentId === agentId)) {
      violations.push({
        type: 'unbacked_action_claim',
        excerpt: m[0],
        detail: `reply credits ${agentId} with completed work but no completed sub-result from that agent is on record`,
      });
    }
    break;
  }

  return violations;
}

module.exports = { decomposeCreateTask, buildTeamDelegationMessages, checkTeamWorkReply };
