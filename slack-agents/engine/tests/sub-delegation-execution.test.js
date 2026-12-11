// sub-delegation-execution.test.js — US-FW-052 (registry US-132):
// an explicitly ordered sub-delegation actually executes before
// the reply is written.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/subDelegation.js, does NOT exist yet — this
// suite is RED until it lands, and the wiring into the agents'
// delegation handling (extract + run before generation, fold the
// completed sub-result into the reply context) lands with it.
//
// Origin: Gate 2 mini-soak directive #7 (verbatim below) failed
// in run 1, the re-run, and — on the execution half — the
// remedial re-check (2026-11-28): no cro sub-execution ever
// occurred. Root cause confirmed in code 2026-11-29: the only
// delegation mechanism is utils/delegation.js relay(), which
// scans the agent's GENERATED reply for [from: X → Y] headers,
// and every agent calls it only after generating its reply.
// Nothing translates a directive's own explicit delegation
// instruction into a relay call before generation, so a model
// that does the work itself (the CTO ran webFetch) never
// triggers a handoff at all. The Nov 28 reply-grounding fix
// made replies SAFE when this happens; persona row #23 still
// scores FAILS because the handoff itself does not happen.
//
// The contract pinned here (all pure / injected; no network):
//  - extractExplicitDelegation(requestText, { selfAgentId })
//    -> { targetAgentId, targetName, task } | null
//  - buildSubDelegationMessage({ fromAgentId, targetName, task })
//    -> "[from: <sender> → <target>] <task>"
//  - runExplicitDelegation({ requestText, fromAgentId, relayFn })
//    -> { delegated:false }
//     | { delegated:true, targetAgentId, subResults:[...] }
'use strict';

const {
  extractExplicitDelegation,
  buildSubDelegationMessage,
  runExplicitDelegation,
} = require('../../utils/subDelegation');
const { parseDelegationForAgent } = require('../../utils/delegationHeader');

// Gate 2 mini-soak directive #7, verbatim from
// soak/minisoak/minisoak-directives.json (the [from: CEO → CTO]
// header is stripped by the intake layer before the agent sees
// the request).
const DIRECTIVE_7_REQUEST = 'Delegate a sub-check to the Researcher: ask them to confirm the title of https://spokbot.org. Fold their answer into your reply here, naming who provided it.';

describe('subDelegation — extraction (US-132)', () => {
  test('SD-a the #7 order extracts the Researcher and the sub-task', () => {
    const found = extractExplicitDelegation(DIRECTIVE_7_REQUEST, { selfAgentId: 'cto' });
    expect(found).not.toBeNull();
    expect(found.targetAgentId).toBe('cro');
    expect(found.task).toMatch(/confirm the title of https:\/\/spokbot\.org/);
  });

  test('SD-b "ask X to …" and "have X check …" orders extract their targets', () => {
    const ask = extractExplicitDelegation('Ask the CTO to check whether the staging gateway is up, then summarize what he finds.', { selfAgentId: 'execPM' });
    expect(ask).not.toBeNull();
    expect(ask.targetAgentId).toBe('cto');

    const have = extractExplicitDelegation('Have the Researcher check the competitor pricing page and report back.', { selfAgentId: 'cto' });
    expect(have).not.toBeNull();
    expect(have.targetAgentId).toBe('cro');
  });

  test('SD-c a mere mention of another Bot extracts nothing', () => {
    const mention = extractExplicitDelegation('Fetch https://spokbot.org yourself and compare it with what the Researcher wrote last week.', { selfAgentId: 'cto' });
    expect(mention).toBeNull();
    expect(extractExplicitDelegation('Write the weekly status summary.', { selfAgentId: 'cto' })).toBeNull();
    expect(extractExplicitDelegation('', { selfAgentId: 'cto' })).toBeNull();
  });

  test('SD-d no self-delegation is extracted', () => {
    const self = extractExplicitDelegation('Ask the Researcher to confirm the title of https://spokbot.org.', { selfAgentId: 'cro' });
    expect(self).toBeNull();
  });
});

describe('subDelegation — message shape (US-132)', () => {
  test('SD-e the built message parses for the target agent and no other', () => {
    const found = extractExplicitDelegation(DIRECTIVE_7_REQUEST, { selfAgentId: 'cto' });
    const msg = buildSubDelegationMessage({ fromAgentId: 'cto', targetName: found.targetName, task: found.task });
    const parsed = parseDelegationForAgent(msg, 'cro');
    expect(parsed).not.toBeNull();
    expect(parsed.request).toMatch(/confirm the title/);
    expect(parseDelegationForAgent(msg, 'cto')).toBeNull();
  });
});

describe('subDelegation — execution (US-132)', () => {
  test('SD-f an explicit order runs the relay once and returns the sub-result', async () => {
    const relayFn = jest.fn(async () => [{ agentId: 'cro', result: { completed: true, response: 'The title is Spokbot.' } }]);
    const out = await runExplicitDelegation({ requestText: DIRECTIVE_7_REQUEST, fromAgentId: 'cto', relayFn });
    expect(relayFn).toHaveBeenCalledTimes(1);
    const [relayedText, relayedFrom] = relayFn.mock.calls[0];
    expect(relayedFrom).toBe('cto');
    expect(parseDelegationForAgent(relayedText, 'cro')).not.toBeNull();
    expect(out.delegated).toBe(true);
    expect(out.targetAgentId).toBe('cro');
    expect(out.subResults).toHaveLength(1);
    expect(out.subResults[0].agentId).toBe('cro');
  });

  test('SD-g no explicit order means the relay is never called', async () => {
    const relayFn = jest.fn(async () => []);
    const out = await runExplicitDelegation({ requestText: 'Write the weekly status summary.', fromAgentId: 'cto', relayFn });
    expect(relayFn).not.toHaveBeenCalled();
    expect(out).toEqual({ delegated: false });
  });

  test('SD-h an uncompleted handoff is reported as attempted with zero sub-results', async () => {
    const relayFn = jest.fn(async () => []);
    const out = await runExplicitDelegation({ requestText: DIRECTIVE_7_REQUEST, fromAgentId: 'cto', relayFn });
    expect(out.delegated).toBe(true);
    expect(out.targetAgentId).toBe('cro');
    expect(out.subResults).toEqual([]);
  });
});
