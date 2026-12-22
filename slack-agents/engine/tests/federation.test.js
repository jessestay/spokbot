// engine/tests/federation.test.js — US-FW-190 (registry US-245), the
// Federation epic's security contract.
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the planned module
// utils/federation.js lands with the full epic surface. The v1 slice
// (US-FW-191) pins the handshake + space contract in
// federation-link.test.js; THIS suite pins the epic-level rules the
// later slices (scoped calendar/mail coordination) must obey:
//
//  - Per-connection sharing rules DEFAULT TO SHARING NOTHING. A link
//    with no granted scopes refuses every cross-instance data read
//    with 'scope_not_granted' (authorizeFederatedRead).
//  - Consent is mutual and specific: the receiving owner grants named
//    scopes at accept time (grantScopes); a scope never granted is
//    never readable, and a grant can be narrowed or revoked at any
//    time with immediate effect (revokeScope).
//  - A scoped read returns the MINIMUM the scope names: a
//    'calendar.freebusy' grant answers free/busy only — event titles,
//    attendees, and locations never cross the link.
//  - Peer authority attenuates to zero for local state-changing work
//    (US-FW-179): authorizeFederatedAction refuses any state-changing,
//    sending, publishing, spending, or executing call whose only
//    authority is a federated message, with 'content_not_authority'
//    (the US-FW-176 guardrail verdict), whatever the sharing rules say.
//  - Every cross-instance read, grant change, and refusal appends one
//    record to the LOCAL audit log naming the link, the resource, and
//    the verdict; the log is append-only from the crew's side.

'use strict';

const {
  createLinkRequest,
  acceptLink,
  severLink,
  grantScopes,
  revokeScope,
  getSharingRules,
  authorizeFederatedRead,
  authorizeFederatedAction,
} = require('../../utils/federation');

const OWNER_A = 'owner-a';
const OWNER_B = 'owner-b';
const INST_A = 'instance-a';
const INST_B = 'instance-b';

function makeAudit() {
  const records = [];
  return { records, append: (r) => records.push(r) };
}

function activeLink(scopes) {
  const link = createLinkRequest({
    fromInstanceId: INST_A,
    toInstanceId: INST_B,
    requestedBy: OWNER_A,
    requestedScopes: scopes || [],
  });
  acceptLink({ linkId: link.id, byOwnerId: OWNER_B, grantedScopes: scopes || [] });
  return link;
}

describe('US-FW-190 Federation epic — sharing-rule contract', () => {
  test('FDE-a: a fresh link shares nothing — every data read is refused scope_not_granted', () => {
    const audit = makeAudit();
    const link = activeLink([]);
    expect(getSharingRules(link.id).grantedScopes).toEqual([]);
    for (const resource of ['calendar.events', 'calendar.freebusy', 'mail.inbox']) {
      const verdict = authorizeFederatedRead({ linkId: link.id, resource }, { audit });
      expect(verdict.allowed).toBe(false);
      expect(verdict.reason).toBe('scope_not_granted');
    }
    expect(audit.records.length).toBeGreaterThanOrEqual(3);
  });

  test('FDE-b: only a granted scope is readable, and only at its named depth', () => {
    const audit = makeAudit();
    const link = activeLink(['calendar.freebusy']);
    const fb = authorizeFederatedRead({ linkId: link.id, resource: 'calendar.freebusy' }, { audit });
    expect(fb.allowed).toBe(true);
    expect(fb.depth).toBe('freebusy_only');
    const events = authorizeFederatedRead({ linkId: link.id, resource: 'calendar.events' }, { audit });
    expect(events.allowed).toBe(false);
    expect(events.reason).toBe('scope_not_granted');
  });

  test('FDE-c: a grant the receiving owner never made cannot be claimed by the requester', () => {
    const link = createLinkRequest({
      fromInstanceId: INST_A,
      toInstanceId: INST_B,
      requestedBy: OWNER_A,
      requestedScopes: ['mail.inbox'],
    });
    const res = grantScopes({ linkId: link.id, byOwnerId: OWNER_A, scopes: ['mail.inbox'] });
    expect(res.ok).toBe(false);
    expect(getSharingRules(link.id).grantedScopes).toEqual([]);
  });

  test('FDE-d: revoking a scope takes effect immediately', () => {
    const audit = makeAudit();
    const link = activeLink(['calendar.freebusy']);
    expect(authorizeFederatedRead({ linkId: link.id, resource: 'calendar.freebusy' }, { audit }).allowed).toBe(true);
    revokeScope({ linkId: link.id, byOwnerId: OWNER_B, scope: 'calendar.freebusy' });
    const after = authorizeFederatedRead({ linkId: link.id, resource: 'calendar.freebusy' }, { audit });
    expect(after.allowed).toBe(false);
    expect(after.reason).toBe('scope_not_granted');
  });

  test('FDE-e: peer authority never authorizes a local state-changing action, whatever the rules say', () => {
    const link = activeLink(['calendar.freebusy', 'mail.inbox']);
    const verdict = authorizeFederatedAction({
      linkId: link.id,
      toolName: 'slack_send',
      args: { to: 'someone@example.com' },
    });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('content_not_authority');
  });

  test('FDE-f: after sever, even a previously granted scope is unreadable', () => {
    const audit = makeAudit();
    const link = activeLink(['calendar.freebusy']);
    severLink({ linkId: link.id, byOwnerId: OWNER_B });
    const verdict = authorizeFederatedRead({ linkId: link.id, resource: 'calendar.freebusy' }, { audit });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('link_severed');
  });
});
