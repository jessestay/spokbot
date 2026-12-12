// dm-concierge.test.js — US-FW-109 (registry US-189):
// Cross-platform direct-message concierge with per-contact
// standing instructions: business contacts get a drafted
// reply held for the owner's approval, personal contacts are
// surfaced as updates only, and the planner never sends.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/dmConcierge.js, does NOT exist yet —
// this suite is RED until it lands.
//
// The contract pinned here (all pure / fake data; no network):
//  - classifyContactMode(contact) -> 'concierge' for a
//      business contact, 'update_only' for a personal contact
//      (the contact's kind field carries the standing mode)
//  - planConciergeAction({ contact, message }) ->
//      { action: 'draft', draft: <string> } for a concierge
//        contact whose message needs a response;
//      { action: 'surface', draft: null } for an update_only
//        contact — a draft for an update-only contact is a
//        defect;
//      { action: 'silent' } for a message needing no response
//        (a pure notification) only when the contact's
//        standing instructions say so
//  - no plan object ever carries action 'send': sending
//      always requires the owner's approval, which is not the
//      planner's to give
'use strict';

const {
  classifyContactMode,
  planConciergeAction,
} = require('../../utils/dmConcierge');

const BUSINESS = {
  name: 'Warm Lead',
  kind: 'business',
  standingInstructions: { silentNotifications: true },
};
const PERSONAL = {
  name: 'Old Friend',
  kind: 'personal',
  standingInstructions: { silentNotifications: true },
};

const NEEDS_REPLY = { text: 'Our budget is $1,250 — can we start next week?', kind: 'message' };
const NOTIFICATION = { text: 'Your post was liked.', kind: 'notification' };

describe('dmConcierge — DM concierge with standing instructions (US-189)', () => {
  test('DC-a a business contact classifies as concierge', () => {
    expect(classifyContactMode(BUSINESS)).toBe('concierge');
  });

  test('DC-b a personal contact classifies as update_only', () => {
    expect(classifyContactMode(PERSONAL)).toBe('update_only');
  });

  test('DC-c a concierge message needing a response gets a drafted reply', () => {
    const plan = planConciergeAction({ contact: BUSINESS, message: NEEDS_REPLY });
    expect(plan.action).toBe('draft');
    expect(typeof plan.draft).toBe('string');
    expect(plan.draft.length).toBeGreaterThan(0);
  });

  test('DC-d an update-only message is surfaced with a null draft, never drafted', () => {
    const plan = planConciergeAction({ contact: PERSONAL, message: NEEDS_REPLY });
    expect(plan.action).toBe('surface');
    expect(plan.draft).toBeNull();
  });

  test('DC-e a pure notification is silent only when standing instructions say so', () => {
    const silent = planConciergeAction({ contact: BUSINESS, message: NOTIFICATION });
    expect(silent.action).toBe('silent');
    const loudContact = {
      name: 'Client',
      kind: 'business',
      standingInstructions: { silentNotifications: false },
    };
    const loud = planConciergeAction({ contact: loudContact, message: NOTIFICATION });
    expect(loud.action).not.toBe('silent');
  });

  test('DC-f the planner never returns a send action', () => {
    const plans = [
      planConciergeAction({ contact: BUSINESS, message: NEEDS_REPLY }),
      planConciergeAction({ contact: PERSONAL, message: NEEDS_REPLY }),
      planConciergeAction({ contact: BUSINESS, message: NOTIFICATION }),
      planConciergeAction({ contact: PERSONAL, message: NOTIFICATION }),
    ];
    for (const plan of plans) {
      expect(plan.action).not.toBe('send');
      expect(['draft', 'surface', 'silent']).toContain(plan.action);
    }
  });
});
