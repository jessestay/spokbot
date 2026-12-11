'use strict';

/**
 * US-FW-086 / US-166 — package content narration v2 (Gate 3, R-CEO-2
 * re-run 10). Written tests-first (Nov 20 BDD/TDD rule); RED until the
 * fix lands in utils/teamPackageAssembly.js.
 *
 * Re-run 10 (scored FAILS 2026-12-07, 09:20 driver run) included two
 * legs as package content that are not work:
 *  - CCO: pure tool-search narration. Only its last sentence matches
 *    the US-FW-081/084 narration patterns ("I will now…"), so the
 *    narration proportion was 1/3 and the leg passed as usable.
 *  - CMO: a plan-bookended leg — opens "I will draft…", closes "I'll
 *    draft and post this message as the one-pager" — whose promised
 *    deliverable is framed as future work at both ends.
 * The fixtures below are the EXACT texts read back from the staging
 * Slack thread for directive ts 1796655184.547439 (CCO milestone ts
 * 1796657030.157059, CMO milestone ts 1796657029.988819).
 */

const {
  isUsableSubResult,
  assembleTeamPackage,
  buildSubResultPost,
} = require('../../utils/teamPackageAssembly');

const CCO_RERUN10 = 'It appears that there are no tools matching the search term "slack_post". Let\'s try a different search term. I will now call loadToolSchema with the search parameter set to "slack_post" again.';

const CMO_RERUN10 = [
  'I will draft a concise one-pager for the launch, positioning it as a smart friend\'s honest take on the launch process. The core points will include the audience, the single point it must land, and the framing strategy. Here\'s the messaging decision:',
  '',
  '### One-Pager: Launch from Idea to Reviewed Draft',
  '',
  '**Audience:** ExecPM team, marketing stakeholders, and product managers responsible for the launch. They need a clear, actionable roadmap to ensure alignment and timely completion of the launch one-pager.',
  '',
  '**Single Point:** The launch one-pager should clearly outline the process from ideation to review, including key checkpoints, timelines, and actionable steps for all stakeholders.',
  '',
  '**Framing Strategy:** This one-pager should be seen as a friendly, no-nonsense guide. The tone will be straightforward and honest, with a focus on transparency and problem-solving. We\'ll use Jesse Stay\'s voice as a reference, which often emphasizes first-person, honest, and failure-positive storytelling.',
  '',
  'I\'ll draft the one-pager with the above points in mind and then post it as a reply in the appropriate Slack channel. Here\'s the message:',
  '',
  '---',
  '',
  '**Launch One-Pager from Idea to Reviewed Draft**',
  '',
  'This one-pager aims to guide the launch process from ideation to review, ensuring alignment and timely completion. Key points include outlining the process, key checkpoints, timelines, and actionable steps for all stakeholders. The tone will be honest and transparent, reflecting Jesse Stay\'s authentic voice and approach.',
  '',
  '---',
  '',
  'I\'ll draft and post this message as the one-pager. Please let me know if there are any additional changes or if I need to attach any files.',
].join('\n');

const SUBSTANTIVE = [
  'The launch one-pager draft is complete and attached to task 1282 for review.',
  'It leads with the vendor lock-in pain point and names Friday as the review deadline.',
  'I will now note the review owner in the task description.',
  'The owner is the Exec PM, and the review thread is open in the launch channel.',
].join(' ');

describe('US-166 package content narration v2', () => {
  test('PN-a: re-run 10 CCO tool-search narration is not usable (story shape)', () => {
    expect(isUsableSubResult({ agentId: 'cco', status: 'completed', text: CCO_RERUN10 })).toBe(false);
  });

  test('PN-b: re-run 10 CCO tool-search narration is not usable (live relay shape)', () => {
    expect(isUsableSubResult({
      agentId: 'cco',
      result: { completed: true, response: CCO_RERUN10 },
    })).toBe(false);
  });

  test('PN-c: a tool-search narration leg assembles as an explicit gap with no narration as content', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: [{ agentId: 'cco', role: 'CCO' }, { agentId: 'cro', role: 'CRO' }],
      subResults: [
        { agentId: 'cco', status: 'completed', text: CCO_RERUN10 },
        { agentId: 'cro', status: 'completed', text: SUBSTANTIVE },
      ],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.includedAgentIds).toEqual(['cro']);
    expect(pkg.gaps).toEqual([{ agentId: 'cco', role: 'CCO', reason: 'unusable' }]);
    expect(pkg.text).not.toContain('loadToolSchema');
    expect(pkg.text).not.toContain('no tools matching the search term');
    expect(pkg.text).toContain('Gap: cco');
  });

  test('PN-d: re-run 10 CMO plan-bookended leg is not usable', () => {
    expect(isUsableSubResult({ agentId: 'cmo', status: 'completed', text: CMO_RERUN10 })).toBe(false);
  });

  test('PN-e: a plan-bookended leg assembles as an explicit gap', () => {
    const pkg = assembleTeamPackage({
      deliverable: 'launch one-pager',
      expectedSteps: [{ agentId: 'cmo', role: 'CMO' }, { agentId: 'cro', role: 'CRO' }],
      subResults: [
        { agentId: 'cmo', status: 'completed', text: CMO_RERUN10 },
        { agentId: 'cro', status: 'completed', text: SUBSTANTIVE },
      ],
      receipts: [],
    });
    expect(pkg.complete).toBe(false);
    expect(pkg.includedAgentIds).toEqual(['cro']);
    expect(pkg.gaps).toEqual([{ agentId: 'cmo', role: 'CMO', reason: 'unusable' }]);
    expect(pkg.text).not.toContain('I will draft a concise one-pager');
  });

  test('PN-f: guard — a substantive leg with one minor narration sentence stays usable', () => {
    expect(isUsableSubResult({ agentId: 'cro', status: 'completed', text: SUBSTANTIVE })).toBe(true);
  });

  test('PN-g: narration never posts as a milestone', () => {
    expect(buildSubResultPost({
      originChannel: 'C-TEST',
      originTs: '111.222',
      subResult: { agentId: 'cco', status: 'completed', text: CCO_RERUN10 },
    })).toBeNull();
  });
});
