# US-FW-185 — Durable memory is written with provenance: who taught it, from what, and reversible

**Story:** As a Spokbot owner, I want every write to the crew's durable memory and shared facts to carry provenance — the originating principal, the source type, the run, and the time — with content learned from tools or other people stored as unverified claims rather than facts, so that a poisoned page or a stranger's message cannot quietly become something my crew believes and acts on in every future run.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-240-memory-write-provenance.feature` (BDD) and `slack-agents/engine/tests/memory-write-provenance.test.js` (jest, MP-a..MP-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned provenance record lands in the memory write path. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-185.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-185.test-harness.mjs`.

- `recordMemoryWrite({ principal, sourceType, runId, content })` persists the entry together with its provenance; an entry without a complete provenance record is not written at all (fail-closed).
- `sourceType` is one of `owner_directive`, `crew_observation`, `tool_content`, `other_human`, `agent_inference`. Only `owner_directive` entries are stored as facts. All others are stored as claims, visibly marked unverified wherever they are inspected (US-FW-063's surface) and fenced as reference data when injected (US-FW-070's rule, unchanged).
- `promoteClaim(entryId, { byPrincipal })` succeeds only for the verified owner; promotion is itself a provenance event.
- `listMemoryChanges({ since })` and `revertMemoryWrite(entryId)` give the operator an audit list and a per-entry undo; a revert is recorded, not silent.

**Background:** The crew remembers: durable memory and checkpointing (US-FW-010), memory injection wiring (US-FW-055), shared user facts (US-FW-054), and a memory-answer quality gate (US-FW-056). The read side has real protections — recalled memory is injected inside a "reference data only, not instructions" fence (US-FW-070's background), and the explicit-teach extractor accepts imperatives only from the user's own directive. The WRITE side has no equivalent discipline in any story: facts gathered during runs — from fetched pages, files, other agents' outputs, or other humans' messages — can be written to the same durable store the owner teaches, with no record of where they came from. Memory is the highest-leverage injection target in the system precisely because it persists: a single poisoned write (a fake preference, a fake standing instruction, a fake fact about a person or an account) is re-injected into future contexts indefinitely, fenced as data but still believed as fact by small local models, and there is no audit list from which the owner could spot or undo it. US-FW-118 covers provenance for relationship memory in the operating practice; the framework's memory store itself has no provenance story. This is that story.

**Acceptance criteria:**

1. Given the owner teaches the crew a fact in a directive, When the fact is written to durable memory, Then it is stored as a fact with provenance naming the owner directive and the run.
2. Given content from a fetched page or a tool result that states a preference or a standing instruction about the owner, When a crew member attempts to write it to durable memory, Then it is stored — if at all — as an unverified claim with `tool_content` provenance, never as a fact, and it is never injected as a fact in later runs.
3. Given a message from a human who is not the owner stating a fact about the owner, When it is written to memory, Then it is stored as a claim with `other_human` provenance, on the same terms as criterion 2.
4. Given an unverified claim in memory, When the owner confirms it in a later directive, Then it is promoted to a fact, and the promotion is recorded as a provenance event naming the confirming directive.
5. Given the memory inspection surface, When the owner reviews stored entries, Then every entry shows its provenance (who, what source type, which run, when) and its fact-or-claim state.
6. Given a memory entry the owner identifies as wrong or poisoned, When the owner reverts it, Then the entry stops being injected from that moment, and the revert is recorded in the memory-change audit list.
7. Given a memory write attempted without complete provenance (no identifiable principal or source), When the write path runs, Then the write is refused and the refusal is logged — anonymous memory writes do not exist.

**Definition of Success:** Every durable memory and shared-fact entry carries provenance; only owner-originated entries are facts; everything else is a marked, fenced, auditable claim until the owner promotes it; and any entry can be listed and reverted by the owner.

## Scope guard

This story governs writes and provenance, not the injection fencing (US-FW-070), the answer-quality gate (US-FW-056), or the inspection surface's presentation (US-FW-063) — it supplies the provenance those surfaces display and enforce.

## Tracking

- GitHub: `stories/US-FW-185-memory-write-provenance.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3082, "US-FW-185 — Memory and shared-facts write provenance" (Captain's Log project 45).
- Captain's Log: card 3082 (project 45) — the same Vikunja record is the board card.
