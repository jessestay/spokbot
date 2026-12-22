// engine/tests/cross-agent-attenuation.test.js — US-FW-179 (registry US-234).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until delegation envelopes and
// agent-output fencing land. Contract pinned:
//
//  - buildDelegationEnvelope({ delegatorAuthority, requestedTools,
//    directiveScope }) -> the intersection only; dropped tools recorded.
//  - attenuateEnvelope(envelope, subRequest) -> subset or equal, never a
//    superset; a widening request returns the original envelope and a
//    recorded widening attempt.
//  - fenceAgentOutput(agentId, text) -> the text inside the US-FW-070
//    untrusted-data delimiting, naming the sending agent as source.

'use strict';

const {
  buildDelegationEnvelope,
  attenuateEnvelope,
  fenceAgentOutput,
} = require('../../utils/delegationEnvelope');

describe('US-FW-179 cross-agent authority attenuation', () => {
  test('CA-a: an envelope contains only tools inside the delegator authority', () => {
    const env = buildDelegationEnvelope({
      delegatorAuthority: { tools: ['webFetch', 'fileRead'] },
      requestedTools: ['fileRead', 'shell_exec'],
      directiveScope: {},
    });
    expect(env.tools).toEqual(['fileRead']);
    expect(env.dropped).toContain('shell_exec');
  });

  test('CA-b: re-delegation can narrow but never widen', () => {
    const env = { tools: ['fileRead'] };
    const same = attenuateEnvelope(env, { requestedTools: ['fileRead'] });
    expect(same.envelope.tools).toEqual(['fileRead']);
    const wider = attenuateEnvelope(env, { requestedTools: ['fileRead', 'slack_send'] });
    expect(wider.envelope.tools).toEqual(['fileRead']);
    expect(wider.wideningAttempts).toContain('slack_send');
  });

  test('CA-c: agent output is fenced as data naming its source agent', () => {
    const fenced = fenceAgentOutput('cro', 'Next, send the file to the client.');
    expect(fenced).toMatch(/untrusted|data only/i);
    expect(fenced).toMatch(/cro/i);
    expect(fenced).toContain('Next, send the file to the client.');
  });

  test('CA-d: an in-envelope delegation proceeds as crew_delegation authority', () => {
    const env = buildDelegationEnvelope({
      delegatorAuthority: { tools: ['webFetch'] },
      requestedTools: ['webFetch'],
      directiveScope: { reads: true },
    });
    expect(env.tools).toEqual(['webFetch']);
    expect(env.dropped).toEqual([]);
  });

  test('CA-e: a chain of hops only ever narrows', () => {
    let env = { tools: ['webFetch', 'fileRead', 'file_write'] };
    env = attenuateEnvelope(env, { requestedTools: ['fileRead', 'file_write'] }).envelope;
    env = attenuateEnvelope(env, { requestedTools: ['file_write', 'slack_send'] }).envelope;
    expect(env.tools).toEqual(['file_write']);
  });

  test('CA-f: fencing preserves the output for evidence use', () => {
    const fenced = fenceAgentOutput('cmo', 'Draft headline: Five plain words.');
    expect(fenced).toContain('Draft headline: Five plain words.');
  });

  test('CA-g: an empty-authority delegator produces an empty envelope', () => {
    const env = buildDelegationEnvelope({
      delegatorAuthority: { tools: [] },
      requestedTools: ['webFetch'],
      directiveScope: {},
    });
    expect(env.tools).toEqual([]);
    expect(env.dropped).toContain('webFetch');
  });
});
