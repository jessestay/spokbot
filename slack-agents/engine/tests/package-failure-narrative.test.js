/**
 * package failure-narrative leg inclusion (US-FW-105 / US-185, Gate 3).
 *
 * Origin: R-CEO-2 re-run 22 scored FAIL on plan §2 (2026-12-11
 * 19:20 driver run). The package INCLUDED the CMO leg as content
 * even though its text only recounts failing to fetch
 * "https://original-request-url/one-pager"; the poller log shows
 * that execution's CMO leg attempting webFetch on
 * https://example.com/one-pager-idea and
 * https://original-request-url/one-pager (all failed) — URLs that
 * appear nowhere in the request or the leg's task. No messaging
 * work was in the included text. The US-FW-089 placeholder-domain
 * rule did not catch it: it requires EVERY extracted domain to be
 * a placeholder domain, and "original-request-url" is not one.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule). RED until
 * teamPackageAssembly judges a leg unusable when ALL of these
 * hold: (a) no judged artifact content; (b) at least one recorded
 * tool execution and none successful; (c) prose carrying failure
 * language tied to a tool attempt; (d) at least one URL in the
 * prose or in the failed receipts' recorded arguments that
 * appears in neither the leg's own task text nor the assembly
 * task text. Guards FN-d…FN-i pin the no-judgement shapes (an
 * honest failure about a requested URL, a leg with a successful
 * execution, no recorded tool work, judged artifact content, no
 * task text, and substantive prose with no failure language) and
 * are green by design.
 *
 * FN-a re-run 22 shape: all-failed fetches of an invented URL,
 *      recounted in prose -> not usable.
 * FN-b the failure-narrative leg assembles as a gap; its
 *      narrative is not package content.
 * FN-c the invented URL lives only in the failed receipts'
 *      arguments -> not usable.
 * FN-d guard: failed fetch of a URL named in the leg task ->
 *      no judgement from this rule (stays usable).
 * FN-e guard: a failed attempt plus a successful execution ->
 *      no judgement (stays usable).
 * FN-f guard: failure-sounding prose, no recorded tool work ->
 *      no judgement (stays usable).
 * FN-g guard: judged artifact content present -> no judgement
 *      (stays usable).
 * FN-h guard: no task text at all -> no judgement (stays usable).
 * FN-i guard: all-failed receipts on an invented URL but the
 *      prose delivers substantive content with no failure
 *      language -> no judgement (stays usable).
 */
'use strict';

const {
  isUsableSubResult,
  assembleTeamPackage,
} = require('../../utils/teamPackageAssembly');

const TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';

const CMO_LEG_TASK = 'Produce messaging decisions for the launch one-pager for sysadmins and CIOs. Ground the messaging in vendor lock-in and data leaving their network, and name the audience pain points.';

const EXPECTED = [
  { agentId: 'cro', role: 'research' },
  { agentId: 'cmo', role: 'messaging' },
  { agentId: 'cco', role: 'drafting' },
];

// The re-run 22 shape, in the live relay form: the prose recounts
// the failed fetch of an invented URL, and every recorded tool
// execution failed. The prose is otherwise on-subject (it echoes
// the leg task's terms in concentrated sentences), so only the
// failure-narrative rule can judge it.
const CMO_FAILURE_NARRATIVE = {
  agentId: 'cmo', role: 'messaging',
  result: {
    completed: true,
    response: 'I attempted to fetch https://original-request-url/one-pager to ground the launch one-pager messaging for sysadmins, but the fetch failed and I was unable to retrieve the page. Because that source could not be loaded, no messaging decisions for the launch one-pager are included here.',
    toolResults: [
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://example.com/one-pager-idea' } },
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://original-request-url/one-pager' } },
    ],
  },
  taskText: CMO_LEG_TASK,
};

// The invented URL appears only in the failed receipt's recorded
// arguments; the prose recounts the failure without naming a URL.
const CMO_FAILURE_RECEIPTS_ONLY = {
  agentId: 'cmo', role: 'messaging',
  result: {
    completed: true,
    response: 'I was unable to retrieve the source for the launch one-pager messaging, and the fetch failed, so no messaging decisions for sysadmins are included here. The launch one-pager messaging for sysadmins could not be grounded in that source.',
    toolResults: [
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://invented-source.invalid/one-pager' } },
    ],
  },
  taskText: CMO_LEG_TASK,
};

// Guard: the failed URL is named in the leg's own task text — an
// honest failure report about a real, requested input.
const CMO_HONEST_FAILURE = {
  agentId: 'cmo', role: 'messaging',
  result: {
    completed: true,
    response: 'I attempted to fetch https://spokbot.org/launch-one-pager to ground the launch one-pager messaging for sysadmins, but the fetch failed and I was unable to retrieve the page. The messaging decisions for the launch one-pager for sysadmins are therefore based on the brief alone.',
    toolResults: [
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://spokbot.org/launch-one-pager' } },
    ],
  },
  taskText: 'Produce messaging decisions for the launch one-pager for sysadmins and CIOs. First fetch https://spokbot.org/launch-one-pager and ground the messaging in vendor lock-in and data leaving their network.',
};

// Guard: a failed attempt is mentioned, but the leg also carries
// a successful recorded execution and substantive prose.
const CMO_FAILED_PLUS_SUCCESS = {
  agentId: 'cmo', role: 'messaging',
  result: {
    completed: true,
    response: 'I was unable to fetch https://original-request-url/one-pager, but the messaging decisions are settled here: the launch one-pager for sysadmins leads with vendor lock-in and data leaving their network, and CIOs get the forced-model point.',
    toolResults: [
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://original-request-url/one-pager' } },
      { tool: 'fileWrite', result: { ok: true, argsSummary: { path: 'slice2/team/one-pager-messaging.txt' } } },
    ],
  },
  taskText: CMO_LEG_TASK,
};

// Guard: failure-sounding prose with no recorded tool work at all.
const CMO_NO_RECEIPTS = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_LEG_TASK,
  text: 'I attempted to fetch https://original-request-url/one-pager to ground the launch one-pager messaging for sysadmins, but the fetch failed and I was unable to retrieve the page. Because that source could not be loaded, no messaging decisions for the launch one-pager are included here.',
  receipts: [],
};

// Guard: judged artifact content present — the artifact rules
// govern, not this one — even though every recorded fetch failed
// on an invented URL and the prose mentions the failure.
const CMO_WITH_ARTIFACT = {
  agentId: 'cmo', role: 'messaging', status: 'completed',
  taskText: CMO_LEG_TASK,
  text: 'The fetch of the background page failed, so the messaging below is grounded in the brief. The launch one-pager messaging for sysadmins leads with vendor lock-in.',
  receipts: [
    { tool: 'webFetch', status: 'error', argsSummary: 'https://original-request-url/one-pager' },
  ],
  artifactContent: 'Launch one-pager messaging: Spokbot is open source and self-hosted, so sysadmins keep their data on their own network with no vendor lock-in and no forced model, and CIOs own the deployment outright.',
};

// Guard: substantive prose, no failure language, even though the
// recorded fetch failed on an invented URL.
const CMO_SUBSTANTIVE_FAILED_RECEIPTS = {
  agentId: 'cmo', role: 'messaging',
  result: {
    completed: true,
    response: 'The launch one-pager messaging for sysadmins leads with vendor lock-in and data leaving their network. CIOs get the ownership point: an open-source crew they can inspect, with no forced model and no black-box cloud agent.',
    toolResults: [
      { tool: 'webFetch', result: { ok: false, argsSummary: 'https://original-request-url/one-pager' } },
    ],
  },
  taskText: CMO_LEG_TASK,
};

describe('US-185 failure-narrative legs on invented inputs', () => {
  test('FN-a a failure narrative on an invented URL with only failed executions is not usable', () => {
    expect(isUsableSubResult(CMO_FAILURE_NARRATIVE, { taskText: TASK })).toBe(false);
  });

  test('FN-b a failure-narrative leg assembles as a gap and its narrative is not package content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: EXPECTED,
      subResults: [CMO_FAILURE_NARRATIVE],
      receipts: [],
      taskText: TASK,
    });
    expect(pkg.includedAgentIds).not.toContain('cmo');
    expect(pkg.gaps.map((g) => g.agentId)).toContain('cmo');
    expect(pkg.text).not.toContain('original-request-url');
    expect(pkg.complete).toBe(false);
  });

  test('FN-c the invented URL recorded only in failed receipts still makes the leg unusable', () => {
    expect(isUsableSubResult(CMO_FAILURE_RECEIPTS_ONLY, { taskText: TASK })).toBe(false);
  });

  test('FN-d an honest failure about a URL named in the leg task stays usable', () => {
    expect(isUsableSubResult(CMO_HONEST_FAILURE, { taskText: TASK })).toBe(true);
  });

  test('FN-e a leg with a successful recorded execution stays usable despite a failed attempt', () => {
    expect(isUsableSubResult(CMO_FAILED_PLUS_SUCCESS, { taskText: TASK })).toBe(true);
  });

  test('FN-f failure-sounding prose with no recorded tool work stays usable under this rule', () => {
    expect(isUsableSubResult(CMO_NO_RECEIPTS, { taskText: TASK })).toBe(true);
  });

  test('FN-g a leg with judged artifact content stays usable under this rule', () => {
    expect(isUsableSubResult(CMO_WITH_ARTIFACT, { taskText: TASK })).toBe(true);
  });

  test('FN-h with no task text at all the failure-narrative rule makes no judgement', () => {
    const noTask = { ...CMO_FAILURE_NARRATIVE };
    delete noTask.taskText;
    expect(isUsableSubResult(noTask)).toBe(true);
  });

  test('FN-i substantive prose with no failure language stays usable despite failed receipts', () => {
    expect(isUsableSubResult(CMO_SUBSTANTIVE_FAILED_RECEIPTS, { taskText: TASK })).toBe(true);
  });
});
