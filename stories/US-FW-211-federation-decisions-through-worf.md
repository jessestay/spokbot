# US-FW-211 — Phase 2: Federation sharing decisions route through Worf

**Story:** As a Spokbot operator linking my instance to another person's instance through the Federation, I want every cross-instance sharing decision — what may leave this instance, what may be accepted from another, and under what redaction — decided by Worf's gate before any data moves, so that the Federation's "sharing starts at nothing" rule has a single, audited decision point and no agent can widen sharing on its own.

**Difficulty:** 5 points. Sizing rationale: the gate, the decision vocabulary, and the Federation link model (US-FW-190/US-FW-191) all exist by the time this story is picked up; the work is the integration seam — a federation data class and destination in the policy, the link layer calling the gate on both the send and receive paths, and tests over the pair — not new machinery.

**Tests:** `tests/harness/US-FW-211.test-harness.mjs` (criterion-evidence harness, node:test) — written tests-first (Nov 20 BDD/TDD rule); RED by design until this story is picked up: every check names a file or symbol this story pins, and fails while it does not exist. When the story is built, the harness turns green alongside the suites it cites (`slack-agents/engine/tests/federation.test.js` gains gate-decision cases; the gate's core suite gains the federation class cases).

**Background:** The Federation (US-FW-190 epic, US-FW-191 v1 slice, filed Dec 22, 2026) links self-hosted Spokbot instances by mutual consent, and its founding rule is that sharing starts at nothing: a link grants no data until a sharing rule says so. Worf's gate (US-FW-206, built Dec 23, 2026 on Jesse's direction — "All private data in Spokbot should go through worf first before deciding what to do with it") is the natural enforcement point for that rule: data leaving for another instance is a forward to an external destination, the exact shape the gate already decides, and data arriving from another instance is private data entering the crew, which Jesse's rule covers equally. This story wires the Federation's link layer through the gate in both directions, adds the policy entries a federation destination needs (per-link scope is data the policy references, never data the gate holds), and keeps the default where the Federation put it: an undecided share is a denied share.

**Acceptance criteria:**

1. Given a Federation link with no sharing rule covering a piece of data, When any agent attempts to send that data across the link, Then the gate's decision is deny and nothing moves — sharing starts at nothing, enforced at the gate, not remembered by the sender.
2. Given a sharing rule that covers a piece of data for a specific link, When an agent sends it, Then the send requests a gate decision naming the federation destination (the link's identifier, never the peer's private details) and proceeds only on allow, or on redact with the named strippings applied.
3. Given data arriving from a linked instance, When the receiving side processes it, Then it requests a gate decision (the data's class, action read or store, the link as source) before any agent touches it, and a deny or an unreachable gate means the data is refused at the boundary — not quarantined into an agent's memory by a side path.
4. Given any cross-instance decision, When the gate decides, Then the audit record carries the link identifier and the direction (outbound or inbound), so the sharing history of a link can be reconstructed from the audit alone.
5. Given the Federation link layer is down or the gate is unreachable, When a share is attempted, Then the share does not happen (fail closed in both directions) and the attempt is visible in the link layer's log as a gate refusal, never retried silently until it succeeds.

## Scope guard

This story is FILED, not built, in the Dec 23, 2026 Worf build, and it depends on the Federation link layer (US-FW-190/US-FW-191) existing. It does NOT design the Federation's consent or pairing flows, does NOT change the gate's decision vocabulary (it adds policy entries and a destination kind), and does NOT permit any default sharing: every criterion above fails toward nothing moving.

## Tracking

- GitHub: `stories/US-FW-211-federation-decisions-through-worf.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Tests: `tests/harness/US-FW-211.test-harness.mjs` (RED by design until pickup).
- Vikunja: task 3232 (project 2, MACF/Spokbot) — the execution task for this story, cross-linked to the story, the harness, and card 3241.
- Captain's Log: card 3241 (project 45) — this story's card, cross-linked to Vikunja task 3232. Parent context: card 3103 (US-FW-190, the Federation epic) and card 3236 (US-FW-206, the gate).
