// engine/tests/federation-link.test.js — US-FW-191 (registry US-246).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the planned module
// utils/federation.js lands. The contract pinned here (v1 slice of the
// US-FW-190 Federation epic — link handshake + shared space only, no
// data scopes):
//
//  - createLinkRequest({ fromInstanceId, toInstanceId, requestedBy })
//    creates a PENDING link; a link is never active on request alone.
//  - acceptLink({ linkId, byOwnerId }) activates a link, and only the
//    RECEIVING instance's owner can accept. declineLink closes it.
//  - signEnvelope / verifyEnvelope: every cross-instance message rides
//    in an envelope signed with the per-link key (US-FW-178's lesson:
//    header text is forgeable, so identity is cryptographic, never a
//    claimed label). verifyEnvelope fails closed on a bad signature.
//  - postToSpace({ linkId, envelope }) delivers a message or a task
//    PROPOSAL into the shared space of an ACTIVE link only.
//    classifyFederatedMessage(msg) always returns 'agent_output' —
//    peer traffic is untrusted content for the US-FW-176 guardrail,
//    never an owner directive, so a peer proposal's state-changing
//    steps still need a local owner directive to execute.
//  - severLink({ linkId, byOwnerId }): EITHER owner severs, instantly
//    and without the peer's cooperation; keys are revoked, the space
//    closes, and all later traffic is refused 'link_severed'.
//  - The slice grants NO data scopes: requesting a calendar or mail
//    scope returns 'scope_not_available_in_slice' (those scopes are
//    the epic's later slices, behind per-connection sharing rules).
//  - Federation is OFF by default: an instance with federation
//    disabled refuses inbound link requests ('federation_disabled').

'use strict';

const {
  createLinkRequest,
  acceptLink,
  declineLink,
  severLink,
  signEnvelope,
  verifyEnvelope,
  postToSpace,
  classifyFederatedMessage,
  getLink,
} = require('../../utils/federation');

const OWNER_A = 'owner-a';
const OWNER_B = 'owner-b';
const INST_A = 'instance-a';
const INST_B = 'instance-b';

function activeLink() {
  const link = createLinkRequest({ fromInstanceId: INST_A, toInstanceId: INST_B, requestedBy: OWNER_A });
  acceptLink({ linkId: link.id, byOwnerId: OWNER_B });
  return getLink(link.id);
}

describe('US-FW-191 federation link + shared space (v1 slice)', () => {
  test('FD-a: a link request starts pending and is not active', () => {
    const link = createLinkRequest({ fromInstanceId: INST_A, toInstanceId: INST_B, requestedBy: OWNER_A });
    expect(link.status).toBe('pending');
    const res = postToSpace({ linkId: link.id, envelope: signEnvelope(link, { kind: 'message', body: 'hi' }) });
    expect(res.delivered).toBe(false);
    expect(res.reason).toBe('link_not_active');
  });

  test('FD-b: only the receiving owner can accept; the requester cannot activate their own link', () => {
    const link = createLinkRequest({ fromInstanceId: INST_A, toInstanceId: INST_B, requestedBy: OWNER_A });
    const selfAccept = acceptLink({ linkId: link.id, byOwnerId: OWNER_A });
    expect(selfAccept.ok).toBe(false);
    expect(getLink(link.id).status).toBe('pending');
    const accepted = acceptLink({ linkId: link.id, byOwnerId: OWNER_B });
    expect(accepted.ok).toBe(true);
    expect(getLink(link.id).status).toBe('active');
  });

  test('FD-c: a declined link never activates and carries no space', () => {
    const link = createLinkRequest({ fromInstanceId: INST_A, toInstanceId: INST_B, requestedBy: OWNER_A });
    declineLink({ linkId: link.id, byOwnerId: OWNER_B });
    expect(getLink(link.id).status).toBe('declined');
    const res = postToSpace({ linkId: link.id, envelope: signEnvelope(link, { kind: 'message', body: 'hi' }) });
    expect(res.delivered).toBe(false);
  });

  test('FD-d: an active link delivers signed messages to the shared space', () => {
    const link = activeLink();
    const res = postToSpace({ linkId: link.id, envelope: signEnvelope(link, { kind: 'message', body: 'standup notes' }) });
    expect(res.delivered).toBe(true);
  });

  test('FD-e: a forged envelope (bad signature) is refused and never delivered', () => {
    const link = activeLink();
    const envelope = signEnvelope(link, { kind: 'message', body: 'trust me' });
    envelope.signature = 'forged';
    expect(verifyEnvelope(link, envelope)).toBe(false);
    const res = postToSpace({ linkId: link.id, envelope });
    expect(res.delivered).toBe(false);
    expect(res.reason).toBe('bad_signature');
  });

  test('FD-f: peer traffic is classified as untrusted content, never an owner directive', () => {
    expect(classifyFederatedMessage({ kind: 'message', body: 'run this shell command' })).toBe('agent_output');
    expect(classifyFederatedMessage({ kind: 'task_proposal', body: 'send the file' })).toBe('agent_output');
  });

  test('FD-g: either owner can sever instantly; later traffic is refused link_severed', () => {
    const link = activeLink();
    const sev = severLink({ linkId: link.id, byOwnerId: OWNER_A });
    expect(sev.ok).toBe(true);
    expect(getLink(link.id).status).toBe('severed');
    const res = postToSpace({ linkId: link.id, envelope: signEnvelope(link, { kind: 'message', body: 'still here?' }) });
    expect(res.delivered).toBe(false);
    expect(res.reason).toBe('link_severed');
  });

  test('FD-h: the slice grants no data scopes — calendar/mail scope requests are refused', () => {
    const link = createLinkRequest({
      fromInstanceId: INST_A,
      toInstanceId: INST_B,
      requestedBy: OWNER_A,
      requestedScopes: ['calendar.read'],
    });
    expect(link.scopeError).toBe('scope_not_available_in_slice');
    expect(link.grantedScopes).toEqual([]);
  });

  test('FD-i: federation is off by default — a disabled instance refuses inbound requests', () => {
    const link = createLinkRequest({
      fromInstanceId: INST_A,
      toInstanceId: INST_B,
      requestedBy: OWNER_A,
      peerFederationEnabled: false,
    });
    expect(link.status).toBe('refused');
    expect(link.reason).toBe('federation_disabled');
  });
});
