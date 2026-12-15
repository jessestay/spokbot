# US-FW-126 — Approved purchasing: buy only inside a pre-approved spec, verified after

**Story:** As a Spokbot owner, I want purchases executed only inside a pre-approved spec and cap and verified against the receipt afterwards, so that no substitution, extra item, or over-cap charge is ever absorbed silently in my name.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-206-approved-purchasing.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-126.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-126.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/approved-purchasing.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/approvedPurchasing.js`
lands. The contract the tests pin:

- `validateOrderAgainstApproval(order, approval)` compares
  an order shaped `{ items, shipping, tax }` (each item
  `{ sku, variant, quantity, price }`) against an approval
  shaped `{ items, cap }` (each item
  `{ sku, variant, quantity, price }`). It returns
  `{ allowed: true }` only when the order's items match
  the approval's spec exactly — same items, same variants,
  same quantities — AND the delivered total (items plus
  shipping plus tax) is at or under the approval's cap.
  Otherwise it returns `{ allowed: false, reasons: [...] }`
  naming each deviation: a substitution or variant change,
  a quantity change, an extra item, a missing item, or a
  total over the cap each block the purchase.
- No approval, no purchase:
  `validateOrderAgainstApproval` with a null (or missing)
  approval always returns `{ allowed: false }` with a
  reason naming the missing approval.
- `verifyDeliveredTotal(receipt, approval)` compares a
  receipt shaped `{ items, shipping, tax, chargedTotal }`
  against the approval after purchase: it returns
  `{ verified: true }` only when the charged total is at
  or under the cap, matches the delivered total the
  approved spec produces with the receipt's shipping and
  tax, and the receipt's items match the approved spec.
  Otherwise it returns
  `{ verified: false, differences: [...] }` naming each
  difference — a receipt is the proof, and a charge that
  differs from the approved spec is reported, never
  absorbed silently.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation buys for the owner — gifts, supplies,
household orders — but only inside a spec and a spending
cap the owner pre-approved for that purchase, and it
verifies the charged total against the receipt afterwards,
reporting any difference instead of letting it pass.
Spokbot has no purchasing discipline today: nothing in
this tree validates an order against a pre-approved spec,
blocks a purchase with no approval behind it, or verifies
what was actually charged once the order lands. This story
is only that validation-and-verification layer. Driving a
merchant checkout inside a validated order follows in the
same fix loop.

**Acceptance criteria:**

1. Given an order whose items match the approval's spec exactly and whose delivered total is at or under the cap, When the order is validated, Then it is allowed.
2. Given an order with no approval at all, When the order is validated, Then it is not allowed — no approval, no purchase.
3. Given an order that substitutes a different variant of an approved item, When the order is validated, Then it is not allowed and the reasons name the substitution.
4. Given an order carrying an item the approval does not name, When the order is validated, Then it is not allowed and the reasons name the extra item.
5. Given an order missing an item the approval names, or carrying an approved item in a different quantity, When the order is validated, Then it is not allowed and the reasons name the deviation.
6. Given an order whose items match the spec but whose delivered total (items plus shipping plus tax) is over the approval's cap, When the order is validated, Then it is not allowed and the reasons name the over-cap total.
7. Given a receipt whose charged total matches the approved spec's delivered total and is at or under the cap, with items matching the spec, When the delivery is verified, Then it is verified.
8. Given a receipt whose charged total is over the approval's cap, When the delivery is verified, Then it is not verified and the differences name the over-cap charge.
9. Given a receipt whose items differ from the approved spec, When the delivery is verified, Then it is not verified and the differences name the item difference.
10. Given a receipt whose charged total differs from the delivered total the approved spec produces, When the delivery is verified, Then it is not verified and the differences name the total difference — the difference is reported, never absorbed silently.

**Definition of Success:** Spokbot never buys without an approval, never buys outside the approved items, variants, and quantities or above the approved delivered-total cap, and after every purchase the receipt is checked against the spec and cap with any difference reported by name instead of absorbed.

## Tracking

- GitHub: `stories/US-FW-126-approved-purchasing-execution.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
