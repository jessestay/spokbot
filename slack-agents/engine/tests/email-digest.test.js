// email-digest.test.js — US-FW-106 (registry US-186):
// Email triage and the twice-daily digest: new mail is
// selected against a watermark, classified by urgency, and
// built into a digest whose alerts stand apart from routine
// items and whose watermark advances only on a complete read.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/emailDigest.js, does NOT exist yet —
// this suite is RED until it lands.
//
// The contract pinned here (all pure / fake data; no network):
//  - selectNewMessages(messages, watermark) -> only messages
//      whose internalDate is after the watermark (all of them
//      when the watermark is null), sorted oldest first
//  - advanceWatermark(watermark, messages) -> the newest
//      internalDate seen, never moving backward; an empty
//      list returns the watermark unchanged
//  - classifyMessage(message) -> 'court_or_delivery_alert'
//      for court notices and delivery-failure notices,
//      'payment_problem' for failed/past-due payment notices,
//      'application_or_school' for job-application and school
//      notices, 'routine' otherwise; classification reads the
//      message's own subject/sender/kind fields
//  - buildDigest({ messages, watermark, readComplete }) ->
//      { alerts, items, newWatermark, coverage }: alerts
//      (court_or_delivery_alert + payment_problem) first and
//      separate from routine items; coverage 'full' and the
//      watermark advances only when readComplete is true;
//      readComplete false -> coverage 'partial' and the
//      watermark does NOT advance
'use strict';

const {
  selectNewMessages,
  advanceWatermark,
  classifyMessage,
  buildDigest,
} = require('../../utils/emailDigest');

const msg = (id, internalDate, fields) => Object.assign(
  { id, internalDate, subject: '', sender: '', kind: '' },
  fields,
);

const COURT = msg('m-court', 3000, {
  subject: 'Court notice: hearing scheduled',
  sender: 'clerk@court.example',
  kind: 'court_notice',
});
const DELIVERY = msg('m-delivery', 2000, {
  subject: 'Delivery failed: package could not be delivered',
  sender: 'no-reply@carrier.example',
  kind: 'delivery_failure',
});
const PAYMENT = msg('m-payment', 2500, {
  subject: 'Payment failed: your card was declined',
  sender: 'billing@vendor.example',
  kind: 'payment_failed',
});
const PAST_DUE = msg('m-pastdue', 2600, {
  subject: 'Your account is past due',
  sender: 'billing@utility.example',
  kind: 'payment_past_due',
});
const APPLICATION = msg('m-application', 1500, {
  subject: 'Update on your job application',
  sender: 'recruiting@employer.example',
  kind: 'job_application',
});
const SCHOOL = msg('m-school', 1200, {
  subject: 'School notice: schedule change',
  sender: 'office@school.example',
  kind: 'school_notice',
});
const ROUTINE = msg('m-routine', 1000, {
  subject: 'Your weekly newsletter',
  sender: 'news@publisher.example',
  kind: 'newsletter',
});

describe('emailDigest — email triage and the twice-daily digest (US-186)', () => {
  test('ED-a only messages after the watermark are selected, sorted oldest first', () => {
    const selected = selectNewMessages([COURT, ROUTINE, DELIVERY], 1500);
    expect(selected.map((m) => m.id)).toEqual(['m-delivery', 'm-court']);
  });

  test('ED-b a null watermark selects all messages, sorted oldest first', () => {
    const selected = selectNewMessages([COURT, ROUTINE, DELIVERY], null);
    expect(selected.map((m) => m.id)).toEqual(['m-routine', 'm-delivery', 'm-court']);
  });

  test('ED-c the watermark advances to the newest internalDate and never moves backward', () => {
    expect(advanceWatermark(1000, [ROUTINE, COURT, DELIVERY])).toBe(3000);
    expect(advanceWatermark(5000, [ROUTINE, COURT])).toBe(5000);
    expect(advanceWatermark(1000, [])).toBe(1000);
    expect(advanceWatermark(null, [])).toBeNull();
  });

  test('ED-d court notices and delivery-failure notices classify as court_or_delivery_alert', () => {
    expect(classifyMessage(COURT)).toBe('court_or_delivery_alert');
    expect(classifyMessage(DELIVERY)).toBe('court_or_delivery_alert');
  });

  test('ED-e payment, application, school, and routine messages classify distinctly', () => {
    expect(classifyMessage(PAYMENT)).toBe('payment_problem');
    expect(classifyMessage(PAST_DUE)).toBe('payment_problem');
    expect(classifyMessage(APPLICATION)).toBe('application_or_school');
    expect(classifyMessage(SCHOOL)).toBe('application_or_school');
    expect(classifyMessage(ROUTINE)).toBe('routine');
  });

  test('ED-f alerts stand separate from routine items in the digest', () => {
    const digest = buildDigest({
      messages: [ROUTINE, COURT, PAYMENT, APPLICATION],
      watermark: 500,
      readComplete: true,
    });
    expect(digest.alerts.map((m) => m.id)).toEqual(
      expect.arrayContaining(['m-court', 'm-payment']),
    );
    expect(digest.alerts).toHaveLength(2);
    expect(digest.items.map((m) => m.id)).not.toContain('m-court');
    expect(digest.items.map((m) => m.id)).not.toContain('m-payment');
    expect(digest.items.map((m) => m.id)).toContain('m-routine');
  });

  test('ED-g a complete read reports full coverage and advances the watermark', () => {
    const digest = buildDigest({
      messages: [ROUTINE, COURT],
      watermark: 500,
      readComplete: true,
    });
    expect(digest.coverage).toBe('full');
    expect(digest.newWatermark).toBe(3000);
  });

  test('ED-h a partial read reports partial coverage and never advances the watermark', () => {
    const digest = buildDigest({
      messages: [ROUTINE, COURT],
      watermark: 500,
      readComplete: false,
    });
    expect(digest.coverage).toBe('partial');
    expect(digest.newWatermark).toBe(500);
  });
});
