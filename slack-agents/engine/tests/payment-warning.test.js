// payment-warning.test.js — US-FW-115 (registry US-195):
// Payment-failure and suspension early warning, surfaced the
// same day.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/paymentWatch.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse operation
// scans notices daily for failed payments, past-due notices,
// removed autopays, and suspension risks, and surfaces each
// as its own same-day alert; Spokbot has no such watch yet.
//
// The contract pinned here (all pure / fake data; no network):
//  - scanNotices(notices) -> alerts only for a failed payment,
//      a past-due notice, a removed autopay, or a suspension
//      risk; each alert is { kind, source, detail } with kind
//      'failed_payment' | 'past_due' | 'autopay_removed' |
//      'suspension_risk'; routine receipts and confirmations
//      produce no alert
//  - separateAlerts(items) -> { alerts, routine } with every
//      alert-class item in alerts, never buried in a digest
//  - dedupeAlerts(alerts, seenKeys) -> only alerts whose
//      kind|source|detail key is not already in seenKeys
'use strict';

const {
  scanNotices,
  separateAlerts,
  dedupeAlerts,
} = require('../../utils/paymentWatch');

const NOTICES = [
  { source: 'card-issuer', text: 'Your payment failed: we could not process your card payment.' },
  { source: 'utility', text: 'Your account is past due. Please pay the outstanding balance.' },
  { source: 'streaming-service', text: 'AutoPay was removed from your account.' },
  { source: 'hosting-provider', text: 'Your account is at risk of suspension unless payment is updated.' },
  { source: 'card-issuer', text: 'Receipt: your payment of $10.00 was received. Thank you.' },
  { source: 'utility', text: 'Payment confirmation: your scheduled payment is confirmed.' },
];

describe('paymentWatch — payment-failure and suspension early warning (US-195)', () => {
  test('PW-a each trouble notice becomes an alert with its kind, source, and detail', () => {
    const alerts = scanNotices(NOTICES);
    expect(alerts).toHaveLength(4);
    expect(alerts.map((a) => a.kind)).toEqual([
      'failed_payment', 'past_due', 'autopay_removed', 'suspension_risk',
    ]);
    expect(alerts[0]).toEqual({
      kind: 'failed_payment',
      source: 'card-issuer',
      detail: 'Your payment failed: we could not process your card payment.',
    });
    expect(alerts[3].source).toBe('hosting-provider');
  });

  test('PW-b routine receipts and confirmations produce no alert', () => {
    const alerts = scanNotices([
      { source: 'card-issuer', text: 'Receipt: your payment of $10.00 was received. Thank you.' },
      { source: 'utility', text: 'Payment confirmation: your scheduled payment is confirmed.' },
      { source: 'shop', text: 'Your order has shipped.' },
    ]);
    expect(alerts).toEqual([]);
  });

  test('PW-c separateAlerts pulls every alert-class item out of a mixed digest', () => {
    const { alerts, routine } = separateAlerts(NOTICES);
    expect(alerts).toHaveLength(4);
    expect(alerts.map((a) => a.kind)).toEqual([
      'failed_payment', 'past_due', 'autopay_removed', 'suspension_risk',
    ]);
    expect(routine).toHaveLength(2);
    expect(routine.map((n) => n.text)).toEqual([
      'Receipt: your payment of $10.00 was received. Thank you.',
      'Payment confirmation: your scheduled payment is confirmed.',
    ]);
  });

  test('PW-d dedupeAlerts returns only alerts not already surfaced', () => {
    const alerts = scanNotices(NOTICES);
    const seen = [
      'failed_payment|card-issuer|Your payment failed: we could not process your card payment.',
    ];
    const fresh = dedupeAlerts(alerts, seen);
    expect(fresh).toHaveLength(3);
    expect(fresh.map((a) => a.kind)).toEqual([
      'past_due', 'autopay_removed', 'suspension_risk',
    ]);
    expect(dedupeAlerts(alerts, [])).toHaveLength(4);
    expect(dedupeAlerts(alerts, new Set(seen))).toHaveLength(3);
  });
});
