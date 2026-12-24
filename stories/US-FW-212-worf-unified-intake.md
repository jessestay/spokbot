# US-FW-212 — Phase 2: one Worf — crew agent and desktop steward share one policy core and one intake

**Story:** As a Spokbot operator, I want the crew-side Worf (the roster agent and gate, US-FW-205/US-FW-206) and the desktop steward Worf (the `steward/` tree) to share one policy core and one decision record, so that a private-data request gets the same decision and leaves the same audit trail no matter which Worf it reaches — there is one security role, not two implementations drifting apart.

**Difficulty:** 8 points. Sizing rationale: the two implementations speak the same vocabulary but live in different stacks (the crew gate in JavaScript, the desktop steward in PowerShell over a local HTTP service); unifying them means extracting the decision rules into one canonical policy source both sides consume, aligning the audit record shape across both, and proving decision parity with a shared test corpus run against both engines — the parity corpus is the bulk of the work and the whole point.

**Tests:** `tests/harness/US-FW-212.test-harness.mjs` (criterion-evidence harness, node:test) — written tests-first (Nov 20 BDD/TDD rule); RED by design until this story is picked up: every check names a file or symbol this story pins, and fails while it does not exist. When the story is built, the harness turns green alongside the suites it cites (a shared decision-corpus file both engines' test suites consume, and parity cases in the gate's core suite and the steward's test suite).

**Background:** Worf exists twice. The desktop steward (`steward/`, stories US-DS-01 and onward) came first: a local steward on the owner's desktop holding private data in an encrypted vault, deciding requests by deterministic policy (requester role × data class × action) before any value is touched, returning receipts and never values. The crew Worf (US-FW-205/US-FW-206, Dec 23, 2026, on Jesse's direction that Worf be an executing Spokbot agent with all private data routed through him) rebuilt the same role for the crew side: a roster agent plus a gate whose policy deliberately mirrors the steward's vocabulary. Two implementations of one role will drift — a class added on one side, a rule tightened on the other — and drift in a security boundary is a vulnerability with good documentation. This story unifies them: one canonical policy source (the classes, owner-only set, and decision matrix defined once, consumed by both engines), one audit record shape, and a shared corpus of decision cases that both engines must answer identically, run in both test suites so drift fails a build on whichever side causes it. The desktop steward's vault and fill-in-place work stay desktop-side; the crew gate stays value-free; unification is about decisions and records, not about moving data between them.

**Acceptance criteria:**

1. Given both Worf implementations, When either loads its policy, Then the data classes, the owner-only set, and the decision matrix come from the one canonical policy source this story establishes — neither tree carries a private copy of the rules that can drift from the other.
2. Given the shared decision corpus (a versioned file of request cases with their expected decisions, covering every class × action pair and the owner-only and identity rules), When the gate's test suite and the steward's test suite each run the corpus against their engine, Then every case matches — a divergence on either side fails that side's build.
3. Given a decision made by either Worf, When its audit record is written, Then the record carries the same fields in the same shape (timestamp, requester role, reference name, class, action, destination, decision, reason, purpose-present, policy version), so one reader — human or tool — can audit both logs without translation.
4. Given a request that could reach either Worf (a crew agent asking about data the desktop steward holds), When it is routed, Then it is decided by the Worf that owns the data's home, under the shared policy, and the other Worf's audit can reference the decision by its record — no request is decided twice with two chances to differ.
5. Given the unification is complete, When either tree's documentation describes Worf, Then it describes one role with two posts (crew gate, desktop steward) and names the canonical policy source — the phrase "the other Worf" appears nowhere.

## Scope guard

This story is FILED, not built, in the Dec 23, 2026 Worf build. It does NOT move the desktop vault, does NOT give the crew gate access to desktop-held values (the gate stays value-free), and does NOT merge the codebases — the steward stays a desktop service and the gate stays a crew hand; what unifies is the policy, the audit shape, and the proof of identical decisions.

## Tracking

- GitHub: `stories/US-FW-212-worf-unified-intake.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Tests: `tests/harness/US-FW-212.test-harness.mjs` (RED by design until pickup).
- Vikunja: task 3233 (project 2, MACF/Spokbot) — the execution task for this story, cross-linked to the story, the harness, and card 3242.
- Captain's Log: card 3242 (project 45) — this story's card, cross-linked to Vikunja task 3233. Parent context: card 3235 (US-FW-205, the crew Worf) and the steward tree's own story store (`steward/stories/`).
