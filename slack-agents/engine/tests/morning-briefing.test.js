// morning-briefing.test.js — US-FW-074 (registry US-154):
// a morning-briefing ask gets a gathered briefing, not a
// capability disclaimer.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/morningBriefing.js, does NOT exist yet —
// this suite is RED until it lands, together with the poller
// wiring that answers a briefing ask deterministically from the
// known status sources (and quality-checks / falls back for any
// model-produced briefing reply).
//
// Origin: Gate 3 persona campaign scenario R-CEO-1, re-run 2
// (scored FAILS 2026-12-02 17:20 run). Asked "What's the state
// of everything this morning?", Exec PM's validated reply
// (ts 1796251174.154409) said it has no access to real-time data
// or external systems without specific files, URLs, or tools and
// asked the user to clarify (status files / website checks /
// Slack messages / Vikunja progress). No briefing was delivered.
// The disclaimer is factually wrong in this tree: the crew has
// known status sources — the standup state (engine/standup.js),
// the Vikunja board, and the open decisions queue.
//
// The contract pinned here (all pure / injected; no network):
//  - isMorningBriefingRequest(text) -> boolean
//  - BRIEFING_SOURCES -> array of source ids including
//    'standup', 'vikunja', 'decisions'
//  - buildMorningBriefing({ sources }) -> prioritized briefing
//    text from injected source data
//  - checkBriefingReply(replyText) ->
//    [{ kind: 'capability_disclaimer' | 'clarification_only' }]
'use strict';

const {
  isMorningBriefingRequest,
  BRIEFING_SOURCES,
  buildMorningBriefing,
  checkBriefingReply,
} = require('../../utils/morningBriefing');

const RCEO1_PROMPT = "What's the state of everything this morning?";
const RERUN2_BAD_REPLY = 'I do not have access to real-time data or external systems '
  + 'to check the "state of everything" without specific files, URLs, or tools. '
  + 'Could you clarify what you need: status files, website checks, Slack messages, '
  + 'or Vikunja progress?';

const FULL_SOURCES = {
  standup: {
    blockers: ['CTO directives are timing out on the local model legs'],
    currentWork: ['The crew is working through the Gate 3 role scenarios'],
  },
  vikunja: {
    openCount: 42,
    topTask: 'Re-run scenario R-CEO-1 in staging',
  },
  decisions: [
    { title: 'Approve the gateway prisma fix', owner: 'user' },
    { title: 'Internal routing note', owner: 'crew' },
  ],
};

describe('morningBriefing — classification (US-154)', () => {
  test('MB-a the R-CEO-1 prompt is a briefing ask, with or without an engine header', () => {
    expect(isMorningBriefingRequest(RCEO1_PROMPT)).toBe(true);
    expect(isMorningBriefingRequest(`[from: CEO → Exec PM] ${RCEO1_PROMPT}`)).toBe(true);
    expect(isMorningBriefingRequest('Give me the morning briefing')).toBe(true);
    expect(isMorningBriefingRequest("What's the state of things?")).toBe(true);
  });

  test('MB-b ordinary tasks, specific questions, and greetings are not briefing asks', () => {
    expect(isMorningBriefingRequest('Write the summary to slice2/minisoak-1.txt')).toBe(false);
    expect(isMorningBriefingRequest('What is the title of spokbot.org?')).toBe(false);
    expect(isMorningBriefingRequest('morning — quick test, reply in thread')).toBe(false);
    expect(isMorningBriefingRequest('')).toBe(false);
  });
});

describe('morningBriefing — sources (US-154)', () => {
  test('MB-c the known status sources include standup, vikunja, and decisions', () => {
    expect(Array.isArray(BRIEFING_SOURCES)).toBe(true);
    expect(BRIEFING_SOURCES).toContain('standup');
    expect(BRIEFING_SOURCES).toContain('vikunja');
    expect(BRIEFING_SOURCES).toContain('decisions');
  });
});

describe('morningBriefing — building the briefing (US-154)', () => {
  test('MB-d the briefing is prioritized, surfaces only user-owned decisions, and carries no scorecard metrics', () => {
    const briefing = buildMorningBriefing({ sources: FULL_SOURCES });
    const blockerAt = briefing.indexOf('timing out on the local model legs');
    const decisionAt = briefing.indexOf('Approve the gateway prisma fix');
    const routineAt = briefing.indexOf('Gate 3 role scenarios');
    expect(blockerAt).toBeGreaterThanOrEqual(0);
    expect(decisionAt).toBeGreaterThanOrEqual(0);
    expect(routineAt).toBeGreaterThanOrEqual(0);
    expect(blockerAt).toBeLessThan(routineAt);
    expect(decisionAt).toBeLessThan(routineAt);
    // Only the user-owned decision is surfaced as the user's.
    expect(briefing).not.toMatch(/Internal routing note/);
    // No raw scorecard metrics: no percentages, no pass/fail tallies.
    expect(briefing).not.toMatch(/\d+\s*%|\d+\s*\/\s*\d+/);
  });

  test('MB-e one unavailable source is named for that source only and the briefing still lands', () => {
    const briefing = buildMorningBriefing({
      sources: { ...FULL_SOURCES, vikunja: { unavailable: true } },
    });
    expect(briefing).toMatch(/vikunja/i);
    expect(briefing).toMatch(/unavailable|not available|could not be read/i);
    expect(briefing).toMatch(/timing out on the local model legs/);
    expect(checkBriefingReply(briefing).map(v => v.kind)).not.toContain('capability_disclaimer');
  });

  test('MB-f an empty morning is reported honestly, naming what was checked, with no clarification ask', () => {
    const briefing = buildMorningBriefing({
      sources: {
        standup: { blockers: [], currentWork: [] },
        vikunja: { openCount: 0 },
        decisions: [],
      },
    });
    expect(briefing).toMatch(/nothing|no .*pressing|all clear/i);
    expect(briefing.toLowerCase()).toMatch(/standup/);
    expect(briefing.toLowerCase()).toMatch(/vikunja/);
    expect(briefing).not.toMatch(/clarify|which (files|urls|tools)|specify/i);
  });
});

describe('morningBriefing — reply quality check (US-154)', () => {
  test('MB-g the re-run 2 reply is flagged as capability_disclaimer and clarification_only', () => {
    const kinds = checkBriefingReply(RERUN2_BAD_REPLY).map(v => v.kind);
    expect(kinds).toContain('capability_disclaimer');
    expect(kinds).toContain('clarification_only');
  });

  test('MB-h the deterministic briefing passes its own quality check', () => {
    const briefing = buildMorningBriefing({ sources: FULL_SOURCES });
    expect(checkBriefingReply(briefing)).toEqual([]);
  });
});

describe('morningBriefing — content quality (US-154, R-CEO-1 re-run 3 gap)', () => {
  const NOISY_SOURCES = {
    standup: {
      blockers: [
        'cto: degraded, 98 failed directives',
        'execPM: degraded, 77 failed directives',
        '[engine] missing_file: /home/ubuntu/spokbot-staging/soak/framework/slack-agents/engine/.engine-gap',
      ],
      currentWork: ['RustDesk VM-side client: install Linux client and connect to desktop'],
    },
    vikunja: { openCount: 0 },
    decisions: [],
  };

  test('MB-i agent failure blockers are sanitized to plain language without counts', () => {
    const briefing = buildMorningBriefing({ sources: NOISY_SOURCES });
    expect(briefing).not.toMatch(/\b98\b|\b77\b/);
    expect(briefing).not.toMatch(/failed directives/i);
    expect(briefing).toMatch(/cto/i);
    expect(briefing).toMatch(/trouble|failing|struggling|not completing/i);
  });

  test('MB-j engine-gap noise is not dumped raw: no [engine] tag, no file paths, no gap type codes', () => {
    const briefing = buildMorningBriefing({ sources: NOISY_SOURCES });
    expect(briefing).not.toMatch(/\[engine\]/i);
    expect(briefing).not.toMatch(/\/home\//);
    expect(briefing).not.toMatch(/missing_file/);
  });

  test('MB-k when no user-owned decisions are waiting, the briefing says so explicitly', () => {
    const briefing = buildMorningBriefing({ sources: NOISY_SOURCES });
    expect(briefing).toMatch(/no decisions (are )?waiting/i);
    const full = buildMorningBriefing({ sources: FULL_SOURCES });
    expect(full).not.toMatch(/no decisions (are )?waiting/i);
  });

  test('MB-l the quality check flags raw metrics, and the sanitized deterministic briefing passes its own check', () => {
    const kinds = checkBriefingReply('Blockers: cto: degraded, 98 failed directives\n[engine] gap: /home/x').map(v => v.kind);
    expect(kinds).toContain('raw_metrics');
    expect(checkBriefingReply(buildMorningBriefing({ sources: NOISY_SOURCES }))).toEqual([]);
  });
});
