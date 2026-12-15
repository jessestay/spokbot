// expert-applications.test.js — US-FW-127 (registry US-207):
// Expert-network and survey applications: apply the same
// day, answer only from the record.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/expertApplications.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. The
// Muse operation applies to every expert-network invitation the
// same day it surfaces, answers screeners truthfully from the
// owner's record, stops and surfaces verbatim any question the
// record cannot answer, and clicks only pre-authorized
// platform consents.
//
// The contract pinned here (all pure / fake data; no network):
//  - planApplication(invite, today) with invite
//      { id, surfacedOn, appliedOn } (YYYY-MM-DD dates) ->
//      { action: 'apply', due: 'same_day' } for a fresh
//        unapplied invite;
//      { action: 'escalate', reason: 'missed_same_day' } for an
//        invite still unapplied after its arrival day;
//      { action: 'none', reason: 'already_applied' } once applied
//  - answerScreener(questions, record) with questions
//      { text, field } and record a field -> value map ->
//      { answers, stopped: null } when every question is
//        answerable from the record; each answer carries the
//        field and the record's value;
//      { answers: <answers so far>, stopped: <exact question
//        text> } at the first question the record cannot
//        truthfully answer — no code path guesses an answer
//  - consentDecision(invite) -> 'click' when consentKind is
//      'platform_terms'; 'surface' for 'substance_restriction'
//      and for any unrecognized kind
'use strict';

const {
  planApplication,
  answerScreener,
  consentDecision,
} = require('../../utils/expertApplications');

const TODAY = '2026-12-11';
const RECORD = {
  role: 'Owner-operator of a social media consultancy',
  llm_use: 'Builds and operates a local-first agent framework',
};

describe('expertApplications — same-day applications, record-only answers (US-207)', () => {
  test('EA-a a fresh invite is planned for the same day', () => {
    const res = planApplication({ id: 'inv-1', surfacedOn: TODAY, appliedOn: null }, TODAY);
    expect(res).toEqual({ action: 'apply', due: 'same_day' });
  });

  test('EA-b a stale unapplied invite escalates as missed_same_day', () => {
    const res = planApplication({ id: 'inv-2', surfacedOn: '2026-12-10', appliedOn: null }, TODAY);
    expect(res).toEqual({ action: 'escalate', reason: 'missed_same_day' });
  });

  test('EA-c an already-applied invite needs no action', () => {
    const res = planApplication({ id: 'inv-3', surfacedOn: '2026-12-10', appliedOn: '2026-12-10' }, TODAY);
    expect(res).toEqual({ action: 'none', reason: 'already_applied' });
  });

  test('EA-d a screener fully covered by the record is answered from the record', () => {
    const res = answerScreener([
      { text: 'What is your current role?', field: 'role' },
      { text: 'How do you use LLMs in your work?', field: 'llm_use' },
    ], RECORD);
    expect(res.stopped).toBeNull();
    expect(res.answers).toEqual([
      { field: 'role', answer: RECORD.role },
      { field: 'llm_use', answer: RECORD.llm_use },
    ]);
  });

  test('EA-e an unanswerable question stops the application and surfaces verbatim, answers so far kept', () => {
    const hard = 'What is your annual inference spend in USD?';
    const res = answerScreener([
      { text: 'What is your current role?', field: 'role' },
      { text: hard, field: 'inference_spend' },
      { text: 'How do you use LLMs in your work?', field: 'llm_use' },
    ], RECORD);
    expect(res.answers).toEqual([{ field: 'role', answer: RECORD.role }]);
    expect(res.stopped).toBe(hard);
  });

  test('EA-f an unanswerable first question returns no answers and stops there', () => {
    const hard = 'How many direct reports do you manage?';
    const res = answerScreener([
      { text: hard, field: 'direct_reports' },
      { text: 'What is your current role?', field: 'role' },
    ], RECORD);
    expect(res.answers).toEqual([]);
    expect(res.stopped).toBe(hard);
  });

  test('EA-g a standard platform consent is clicked on the owner pre-authorization', () => {
    expect(consentDecision({ id: 'inv-1', consentKind: 'platform_terms' })).toBe('click');
  });

  test('EA-h a substance restriction is surfaced, never clicked', () => {
    expect(consentDecision({ id: 'inv-2', consentKind: 'substance_restriction' })).toBe('surface');
  });

  test('EA-i an unrecognized consent kind is surfaced by default', () => {
    expect(consentDecision({ id: 'inv-3', consentKind: 'data_resale_waiver' })).toBe('surface');
    expect(consentDecision({ id: 'inv-4' })).toBe('surface');
  });
});
