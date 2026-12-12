// email-drafting.test.js — US-FW-107 (registry US-187):
// Email drafting in the owner's voice, drafts only: money is
// compacted, voice violations are flagged, recipients are
// checked for a real name or address, and no send is allowed
// without the owner's approval recorded on the action.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/emailDrafting.js, does NOT exist yet —
// this suite is RED until it lands.
//
// The contract pinned here (all pure / fake data; no network):
//  - compactMoney(text) -> spelled-out billion/million
//      magnitudes rewritten compact: "15.1 billion dollars"
//      -> "$15.1 billion"; "2 million dollars" -> "$2 million"
//  - findVoiceViolations(text) -> array of violation kinds
//      found, from: 'em_dash', 'semicolon',
//      'spelled_out_money', 'defensive_hedge' (the phrase
//      "my read" used as a self-label, or "I label it that
//      way")
//  - isAddressedByName(draft) -> false when draft.recipient is
//      an internal id token (/^r-\d+$/ or a bare numeric id),
//      true when it is a name or an email address
//  - guardOutbound(action) -> { type: 'send', approval: null }
//      returns { allowed: false, reason: 'drafts_only' };
//      { type: 'send', approval: { approvedBy: 'owner' } }
//      returns { allowed: true }; { type: 'create_draft' }
//      always returns { allowed: true }
'use strict';

const {
  compactMoney,
  findVoiceViolations,
  isAddressedByName,
  guardOutbound,
} = require('../../utils/emailDrafting');

describe('emailDrafting — drafting in the owner voice, drafts only (US-187)', () => {
  test('DR-a spelled-out billion and million magnitudes compact to dollar form', () => {
    expect(compactMoney('The round was 15.1 billion dollars in total.'))
      .toBe('The round was $15.1 billion in total.');
    expect(compactMoney('They raised 2 million dollars last year.'))
      .toBe('They raised $2 million last year.');
    expect(compactMoney('No money figures here.'))
      .toBe('No money figures here.');
  });

  test('DR-b an em dash and a semicolon are voice violations', () => {
    expect(findVoiceViolations('This matters — a lot.')).toContain('em_dash');
    expect(findVoiceViolations('One clause; another clause.')).toContain('semicolon');
    expect(findVoiceViolations('A clean, plain sentence.')).toEqual([]);
  });

  test('DR-c spelled-out money is a voice violation', () => {
    expect(findVoiceViolations('The deal was 15.1 billion dollars.'))
      .toContain('spelled_out_money');
    expect(findVoiceViolations('The deal was $15.1 billion.'))
      .not.toContain('spelled_out_money');
  });

  test('DR-d a defensive hedge is a voice violation', () => {
    expect(findVoiceViolations('That is my read on the announcement.'))
      .toContain('defensive_hedge');
    expect(findVoiceViolations('I label it that way in the draft.'))
      .toContain('defensive_hedge');
    expect(findVoiceViolations('Meta is moving away from ads toward commerce.'))
      .not.toContain('defensive_hedge');
  });

  test('DR-e a draft addressed by internal id is not addressed by name', () => {
    expect(isAddressedByName({ recipient: 'r-12345' })).toBe(false);
    expect(isAddressedByName({ recipient: '98765' })).toBe(false);
    expect(isAddressedByName({ recipient: 'Sarah Perez' })).toBe(true);
    expect(isAddressedByName({ recipient: 'sarah@example.com' })).toBe(true);
  });

  test('DR-f an unapproved send is refused as drafts_only', () => {
    expect(guardOutbound({ type: 'send', approval: null }))
      .toEqual({ allowed: false, reason: 'drafts_only' });
    expect(guardOutbound({ type: 'send' }))
      .toEqual({ allowed: false, reason: 'drafts_only' });
  });

  test('DR-g an owner-approved send and any draft creation are allowed', () => {
    expect(guardOutbound({ type: 'send', approval: { approvedBy: 'owner' } }))
      .toEqual({ allowed: true });
    expect(guardOutbound({ type: 'create_draft' })).toEqual({ allowed: true });
    expect(guardOutbound({ type: 'create_draft', approval: null }))
      .toEqual({ allowed: true });
  });
});
