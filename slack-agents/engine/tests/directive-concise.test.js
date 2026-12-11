// directive-concise.test.js — Phase 4 (US-FW-043): the
// output-verbosity experiment flag.
//
// Phase 3 slice 1 measured the shaped directive turn under the
// staging CPU cap: prompt eval 9.09 tok/s, decode only ~2.24
// tok/s, and battery A's first round generated 1,041 tokens
// before/while calling tools. Generation verbosity is now the
// latency driver; this flag is the experiment apparatus for
// measuring whether output discipline buys it back. Defaults
// do not change: flag off is the identity.
//
// The contract pinned here (utils/anthropic.js):
//  - MACF_DIRECTIVE_CONCISE unset/off: no concise addendum in
//    the assembled native context; clampDirectiveMaxTokens is
//    the identity.
//  - Flag on: the context gains the concise addendum (no prose
//    on tool-call turns; final reply capped in length) and the
//    clamp caps maxTokens at MACF_DIRECTIVE_CONCISE_MAX_TOKENS
//    (default 500), never raising a smaller caller value.
'use strict';

function impl(rel, name) {
  try { return require(rel); }
  catch (e) { throw new Error(`missing implementation ${name}: ${e.message}`); }
}

const anthropic = impl('../../utils/anthropic', 'utils/anthropic.js');

afterEach(() => {
  delete process.env.MACF_DIRECTIVE_CONCISE;
  delete process.env.MACF_DIRECTIVE_CONCISE_MAX_TOKENS;
});

describe('directive concise experiment flag', () => {
  test('flag off: no concise addendum, clamp is the identity', () => {
    delete process.env.MACF_DIRECTIVE_CONCISE;
    expect(anthropic.directiveConciseEnabled()).toBe(false);
    const ctx = anthropic.buildNativeContext('do the work');
    expect(ctx).not.toContain('Concise mode');
    expect(anthropic.clampDirectiveMaxTokens(2000)).toBe(2000);
    expect(anthropic.clampDirectiveMaxTokens(300)).toBe(300);
  });

  test('flag on: addendum present, clamp caps at the default 500 and never raises', () => {
    process.env.MACF_DIRECTIVE_CONCISE = '1';
    expect(anthropic.directiveConciseEnabled()).toBe(true);
    const ctx = anthropic.buildNativeContext('do the work');
    expect(ctx).toContain('Concise mode');
    expect(ctx).toContain('three short sentences');
    expect(anthropic.clampDirectiveMaxTokens(2000)).toBe(500);
    expect(anthropic.clampDirectiveMaxTokens(300)).toBe(300);
  });

  test('flag on with an explicit cap: the env cap wins', () => {
    process.env.MACF_DIRECTIVE_CONCISE = '1';
    process.env.MACF_DIRECTIVE_CONCISE_MAX_TOKENS = '800';
    expect(anthropic.clampDirectiveMaxTokens(2000)).toBe(800);
    expect(anthropic.clampDirectiveMaxTokens(650)).toBe(650);
  });
});
