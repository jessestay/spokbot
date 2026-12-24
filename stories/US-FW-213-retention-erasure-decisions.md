# US-FW-213 — Phase 2: retention and erasure decisions through the gate

**Story:** As a Spokbot operator, I want how long private data is kept, and when it must be erased, decided by Worf's gate under policy — with the erasure itself verified and audited — so that private data does not accumulate forever by default and "we deleted it" is a claim with a record behind it.

**Difficulty:** 5 points. Sizing rationale: the decision machinery exists (the gate already decides the delete action and escalates the sensitive cases); the new work is the retention half — per-class retention periods in policy, a sweep that asks the gate about aged data instead of deleting on its own schedule, and erasure verification that reads back the data's home — spread across stores whose shapes differ, which is where the care goes.

**Tests:** `tests/harness/US-FW-213.test-harness.mjs` (criterion-evidence harness, node:test) — written tests-first (Nov 20 BDD/TDD rule); RED by design until this story is picked up: every check names a file or symbol this story pins, and fails while it does not exist. When the story is built, the harness turns green alongside the suites it cites (`hands/servers/worf-gate/tests/gateRetention.test.js` for the retention decisions, and the steward-side erasure-verification cases where desktop data is concerned).

**Background:** The gate (US-FW-206) decides what may happen to private data at the moment an agent touches it. It says nothing about time: data the crew legitimately stored stays stored indefinitely, because no mechanism asks whether it should still exist. Jesse's rule — all private data goes through Worf first — extends naturally to the end of the data's life: retention and erasure are decisions, and decisions are Worf's. This story adds the time dimension to the policy (a retention period per data class, with owner-only classes defaulting to "kept until the owner says otherwise" and private communications and personal identifiers carrying finite defaults), a retention sweep that inventories aged private data by reference and asks the gate what to do with each item — keep, erase, or escalate — and an erasure path that verifies the deletion in the data's home store and writes the verification into the audit. Nothing in this story deletes anything on its own authority: the sweep proposes through the gate, the gate decides under policy, and owner-only data always escalates rather than expiring silently.

**Acceptance criteria:**

1. Given the gate's policy, When it is read, Then every data class carries a retention rule — a finite period or an explicit keep-until-owner-decision — and a class with no rule is a policy defect the gate's own tests catch, never a silent infinite retention.
2. Given private data older than its class's retention period, When the retention sweep runs, Then the item is presented to the gate by reference for a retention decision (keep, erase, or escalate) and the sweep acts only on the decision returned — the sweep holds no deletion authority of its own.
3. Given an owner-only data class (banking, tax-ids, health), When its retention is evaluated, Then the decision is escalate regardless of age — owner data never expires by clock; only Jesse retires it.
4. Given a gate decision to erase, When the erasure executes, Then the item's home store is read back to verify the data is gone, and the audit records the erasure and its verification — an erasure that cannot be verified is reported as failed, never as done.
5. Given any retention decision or erasure, When the audit is read, Then it shows the item's reference, class, age basis, decision, and (for erasures) the verification result — metadata only, as always: the audit of a deletion must not itself become a copy of what was deleted.

## Scope guard

This story is FILED, not built, in the Dec 23, 2026 Worf build. It does NOT set the actual retention periods — those are Jesse's policy call, taken when the story is picked up; the story builds the mechanism that enforces whatever periods the policy carries. It does NOT reach into stores the crew does not own, and it never erases owner-only data on a timer (criterion 3).

## Tracking

- GitHub: `stories/US-FW-213-retention-erasure-decisions.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Tests: `tests/harness/US-FW-213.test-harness.mjs` (RED by design until pickup).
- Vikunja: task 3234 (project 2, MACF/Spokbot) — the execution task for this story, cross-linked to the story, the harness, and card 3243.
- Captain's Log: card 3243 (project 45) — this story's card, cross-linked to Vikunja task 3234. Parent context: card 3236 (US-FW-206, the gate whose policy gains the time dimension).
