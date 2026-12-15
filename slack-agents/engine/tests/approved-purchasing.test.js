// approved-purchasing.test.js — US-FW-126 (registry US-206):
// Approved purchasing: buy only inside a pre-approved spec,
// verified after.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/approvedPurchasing.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order. The
// Muse operation buys for the owner only inside a spec and cap
// he pre-approved, and verifies the charged total against the
// receipt afterwards, reporting any difference.
//
// The contract pinned here (all pure / fake data; no network):
//  - validateOrderAgainstApproval(order, approval) with order
//      { items, shipping, tax } and approval { items, cap },
//      items { sku, variant, quantity, price } ->
//      { allowed: true } only when items match the spec exactly
//        (same items, variants, quantities) AND the delivered
//        total (items + shipping + tax) is at or under cap;
//      { allowed: false, reasons: [...] } naming each deviation
//        otherwise; a null approval always returns allowed false
//  - verifyDeliveredTotal(receipt, approval) with receipt
//      { items, shipping, tax, chargedTotal } ->
//      { verified: true } only when the charged total is at or
//        under cap, equals the approved spec's delivered total
//        with the receipt's shipping and tax, and the receipt's
//        items match the spec;
//      { verified: false, differences: [...] } naming each
//        difference otherwise — reported, never absorbed
'use strict';

const {
  validateOrderAgainstApproval,
  verifyDeliveredTotal,
} = require('../../utils/approvedPurchasing');

const APPROVAL = {
  cap: 60,
  items: [
    { sku: 'gift-set-1', variant: 'lavender', quantity: 1, price: 40 },
    { sku: 'card-1', variant: 'standard', quantity: 1, price: 5 },
  ],
};
// Approved delivered total with 5 shipping and 2 tax: 40 + 5 + 5 + 2 = 52.
const orderMatching = () => ({
  items: [
    { sku: 'gift-set-1', variant: 'lavender', quantity: 1, price: 40 },
    { sku: 'card-1', variant: 'standard', quantity: 1, price: 5 },
  ],
  shipping: 5,
  tax: 2,
});
const reasonsText = (res) => (res.reasons || []).join(' ');
const differencesText = (res) => (res.differences || []).join(' ');

describe('approvedPurchasing — buy only inside a pre-approved spec (US-206)', () => {
  test('AP-a an order matching the spec with a delivered total at or under the cap is allowed', () => {
    const res = validateOrderAgainstApproval(orderMatching(), APPROVAL);
    expect(res).toEqual({ allowed: true });
  });

  test('AP-b no approval, no purchase: a null approval always blocks', () => {
    const res = validateOrderAgainstApproval(orderMatching(), null);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/approval/i);
    const missing = validateOrderAgainstApproval(orderMatching(), undefined);
    expect(missing.allowed).toBe(false);
  });

  test('AP-c a substituted variant blocks the purchase and is named', () => {
    const order = orderMatching();
    order.items[0] = { sku: 'gift-set-1', variant: 'rose', quantity: 1, price: 40 };
    const res = validateOrderAgainstApproval(order, APPROVAL);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/gift-set-1/);
  });

  test('AP-d an extra item blocks the purchase and is named', () => {
    const order = orderMatching();
    order.items.push({ sku: 'balloon-1', variant: 'standard', quantity: 1, price: 3 });
    const res = validateOrderAgainstApproval(order, APPROVAL);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/balloon-1/);
  });

  test('AP-e a missing item blocks the purchase and is named', () => {
    const order = orderMatching();
    order.items = [order.items[0]];
    const res = validateOrderAgainstApproval(order, APPROVAL);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/card-1/);
  });

  test('AP-f a wrong quantity blocks the purchase and is named', () => {
    const order = orderMatching();
    order.items[1] = { sku: 'card-1', variant: 'standard', quantity: 2, price: 5 };
    const res = validateOrderAgainstApproval(order, APPROVAL);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/card-1/);
  });

  test('AP-g a delivered total over the cap blocks the purchase even when items match', () => {
    const order = orderMatching();
    order.shipping = 20;
    const res = validateOrderAgainstApproval(order, APPROVAL);
    expect(res.allowed).toBe(false);
    expect(reasonsText(res)).toMatch(/cap|total/i);
  });

  test('AP-h a receipt matching the spec and cap verifies', () => {
    const receipt = { ...orderMatching(), chargedTotal: 52 };
    const res = verifyDeliveredTotal(receipt, APPROVAL);
    expect(res).toEqual({ verified: true });
  });

  test('AP-i a receipt charged over the cap does not verify and names the charge', () => {
    const receipt = { ...orderMatching(), chargedTotal: 75 };
    const res = verifyDeliveredTotal(receipt, APPROVAL);
    expect(res.verified).toBe(false);
    expect(differencesText(res)).toMatch(/cap|total/i);
  });

  test('AP-j a receipt whose items differ from the spec does not verify and names the item', () => {
    const receipt = orderMatching();
    receipt.items[0] = { sku: 'gift-set-1', variant: 'rose', quantity: 1, price: 40 };
    receipt.chargedTotal = 52;
    const res = verifyDeliveredTotal(receipt, APPROVAL);
    expect(res.verified).toBe(false);
    expect(differencesText(res)).toMatch(/gift-set-1/);
  });

  test('AP-k a charged total differing from the approved delivered total is reported, never absorbed', () => {
    const receipt = { ...orderMatching(), chargedTotal: 55 };
    const res = verifyDeliveredTotal(receipt, APPROVAL);
    expect(res.verified).toBe(false);
    expect(differencesText(res)).toMatch(/total/i);
  });
});
