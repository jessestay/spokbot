// engine/tests/natural-recovery-header.test.js — US-FW-075 (US-155):
// a recovered natural-language directive keeps its delegation header.
//
// Gate 3, R-CEO-2 (2026-12-03): the natural task "Take the launch
// one-pager from idea to reviewed draft by Friday." was claimed by
// execPM, its first execution was killed mid-flight (staging OOM),
// and the claim sweep recovered it with the claim's stored text —
// the ORIGINAL PLAIN MESSAGE. The execution item the poller builds
// carries the synthetic header "[from: Human → Exec PM] …", but the
// natural-intake claim stores the plain text, so every recovered
// attempt reached handleDelegation as bare text, parseDelegation-
// ForAgent returned null, the agent returned false in 0.0s, and
// the directive burned all 6 lifetime attempts as no_result and
// dead-lettered FINAL (park ticket 1489; the dead-letter record's
// own text has no header anywhere).
//
// The fix pinned here lives in utils/delegationHeader.js
// (ensureDelegationHeader) and in the claim-sweep recovery path
// (engine/directiveClaims.js sweepExpiredClaims): recovered text
// is guaranteed executable by its agent before it is requeued.
'use strict';

const {
  parseDelegationForAgent,
  ensureDelegationHeader,
} = require('../../utils/delegationHeader');
const { tryClaim, sweepExpiredClaims } = require('../directiveClaims');

const PLAIN_TASK = 'Take the launch one-pager from idea to reviewed draft by Friday.';
const HEADERED = '[from: CEO → Exec PM] Take the launch one-pager from idea to reviewed draft by Friday.';
const OTHER_AGENT_HEADERED = '[from: CEO → CTO] Take the launch one-pager from idea to reviewed draft by Friday.';

describe('US-155 natural-recovery header guarantee', () => {
  test('NR-a plain natural text is wrapped so its target agent accepts it, request verbatim', () => {
    const wrapped = ensureDelegationHeader(PLAIN_TASK, 'execPM');
    const parsed = parseDelegationForAgent(wrapped, 'execPM');
    expect(parsed).not.toBeNull();
    expect(parsed.request).toBe(PLAIN_TASK);
  });

  test('NR-b a text already headered for the same agent is returned unchanged', () => {
    expect(ensureDelegationHeader(HEADERED, 'execPM')).toBe(HEADERED);
  });

  test('NR-c a text headered for a different agent is never rewritten', () => {
    expect(ensureDelegationHeader(OTHER_AGENT_HEADERED, 'execPM')).toBe(OTHER_AGENT_HEADERED);
  });

  test('NR-d unknown agent or empty text is returned unchanged, nothing invented', () => {
    expect(ensureDelegationHeader(PLAIN_TASK, 'no-such-agent')).toBe(PLAIN_TASK);
    expect(ensureDelegationHeader('', 'execPM')).toBe('');
    expect(ensureDelegationHeader(null, 'execPM')).toBe(null);
  });

  test('NR-e wrapping is idempotent', () => {
    const once = ensureDelegationHeader(PLAIN_TASK, 'execPM');
    expect(ensureDelegationHeader(once, 'execPM')).toBe(once);
  });

  test('NR-f a swept plain-text claim requeues in a form its agent accepts', () => {
    const state = {};
    const now = Date.now();
    tryClaim(state, {
      channel: 'C-TEST', ts: '111.222', claimer: 'poller', now: now - 10000000,
      item: { agentId: 'execPM', msgTs: '111.222', text: PLAIN_TASK, requeues: 0, attempts: 1 },
    });
    const requeued = [];
    const swept = sweepExpiredClaims(state, { now, requeue: (item) => requeued.push(item) });
    expect(swept).toEqual(['C-TEST:111.222']);
    expect(requeued).toHaveLength(1);
    const parsed = parseDelegationForAgent(requeued[0].text, 'execPM');
    expect(parsed).not.toBeNull();
    expect(parsed.request).toBe(PLAIN_TASK);
  });

  test('NR-g a swept headered claim requeues byte-identical', () => {
    const state = {};
    const now = Date.now();
    tryClaim(state, {
      channel: 'C-TEST', ts: '333.444', claimer: 'poller', now: now - 10000000,
      item: { agentId: 'execPM', msgTs: '333.444', text: HEADERED, requeues: 0, attempts: 1 },
    });
    const requeued = [];
    sweepExpiredClaims(state, { now, requeue: (item) => requeued.push(item) });
    expect(requeued).toHaveLength(1);
    expect(requeued[0].text).toBe(HEADERED);
  });

  test('NR-h the R-CEO-2 shape: a plain claim for another agent also recovers executable', () => {
    const state = {};
    const now = Date.now();
    tryClaim(state, {
      channel: 'C-TEST', ts: '555.666', claimer: 'poller', now: now - 10000000,
      item: { agentId: 'lawyer', msgTs: '555.666', text: 'Review the draft contract terms.', requeues: 0, attempts: 2 },
    });
    const requeued = [];
    sweepExpiredClaims(state, { now, requeue: (item) => requeued.push(item) });
    expect(requeued).toHaveLength(1);
    const parsed = parseDelegationForAgent(requeued[0].text, 'lawyer');
    expect(parsed).not.toBeNull();
    expect(parsed.request).toBe('Review the draft contract terms.');
    // And it must not parse for a different agent.
    expect(parseDelegationForAgent(requeued[0].text, 'execPM')).toBeNull();
  });
});
