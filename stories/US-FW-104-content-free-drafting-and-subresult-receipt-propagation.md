# US-FW-104 — Content-free drafting artifacts assemble as gaps, and engine-recorded sub-result receipts reach the package receipts line

**Story:** As a Spokbot user who asked the Exec PM for a team deliverable, I want a leg whose artifact content merely restates the request — exactly, or as a verbatim piece of its own leg task or of the original request — to be packaged as a gap rather than as a draft, and the package's receipts line to name the tools the included legs actually executed as recorded in their engine tool results, so that a package never presents a restated order as finished work or reports "no receipts" for work its own legs verifiably did.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed leg whose judged artifact content is normalized-equal to the assembly task text while its own recorded leg task text is a longer, different instruction, When its usability is judged against the assembly task text, Then it is not usable — restating the original request is not a draft, and the echo comparison is not limited to the leg's own task text.
2. Given a completed leg whose judged artifact content is a verbatim contained piece of its own leg task text (normalized containment, not only exact equality), When its usability is judged, Then it is not usable.
3. Given a content-free leg among the expected steps, When the team package is assembled, Then the leg appears as an explicit gap and its restated content does not appear as package content.
4. Given a leg whose judged artifact content is a genuine draft that differs from both its leg task text and the assembly task text, When its usability is judged, Then it stays usable on this rule.
5. Given a leg with judged artifact content and no task text supplied at all, When its usability is judged, Then this story's content-free rule makes no judgement.
6. Given an included leg in the live relay shape whose engine-recorded tool results (`toolResults`, each entry's success marked by `result.ok === true` or a direct ok/status) contain a successful tool execution and an empty caller-supplied run ledger, When the team package is assembled, Then the receipts line names that tool.
7. Given an included leg carrying only self-reported receipts in its `receipts` field (no engine-recorded tool results) and an empty caller ledger, When the team package is assembled, Then the receipts line still reads "none recorded" — a leg's self-report is never credited as run evidence (the US-FW-089 / US-169 rule is preserved).
8. Given a leg whose engine-recorded tool results are all failed, or a leg that assembled as a gap, When the team package is assembled, Then none of that leg's tools appear in the receipts line.
9. Given a caller ledger naming one successful tool and an included leg's engine-recorded tool results naming another, When the team package is assembled, Then the receipts line names both, ledger first, with no tool named twice.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-104.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-104.test-harness.mjs`.

`slack-agents/engine/features/us-184-content-free-drafting-receipt-propagation.feature` (BDD) and `slack-agents/engine/tests/package-content-free-receipt-propagation.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- Content-free judgement, inside `isUsableSubResult` / `assembleTeamPackage`: judged artifact content (write-time content in preference to read-back, per US-FW-090) that is normalized-equal to, or normalized-contained in, EITHER the leg's own task text OR the assembly task text is an echo of the order, not a deliverable. The existing exact-equality echo rule against the leg task alone (US-FW-089) is a special case of this rule, not a replacement for it.
- Receipt propagation, inside `assembleTeamPackage`: the receipts line is built from the caller-supplied run ledger PLUS the engine-recorded tool results of the INCLUDED legs only, in that order, de-duplicated, counting only affirmative successes. Provenance is the distinction: `toolResults` entries are execution records the engine produced while running the leg; a sub-result's `receipts` field is text the leg carries about itself and stays uncredited, exactly as US-FW-089 / US-169 pinned. Normalization must therefore preserve which receipts came from `toolResults` so assembly can tell them apart.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 21 (scored FAIL on plan §2 in the 2026-12-11 11:20 driver run). US-FW-103 / US-183 was live-proven in part — the invented-file failure did not recur and both included legs' claimed files were verified on disk — but the package still failed on content and evidence:

- **A content-free drafting leg was included.** The CCO drafting artifact (131 bytes) merely restates the original request verbatim; it contains no one-pager draft at all. The existing echo rule (`isEchoWrite`) compares judged content only against the leg's OWN task text with exact normalized equality, and a US-FW-102 leg task is a longer instruction (artifact path, naming instruction, the quoted original request), so a verbatim restatement of the original request — or of one sentence of the leg task — is never equal to the whole leg task and passes.
- **Sub-result receipts still do not reach the package.** The package read "Receipts: none recorded for the included sub-results" even though the poller log shows fileWrite → ok for all three legs. `assembleTeamPackage` builds the receipts line ONLY from the caller-supplied run ledger (the US-FW-089 rule, written when leg-carried receipts were the only sub-result shape), and the finalize caller supplies the parent's ledger, not the legs'. Since US-FW-101, live legs return engine-recorded `toolResults` that normalization already maps into receipts — but provenance is discarded, so assembly cannot credit the engine's own records without also crediting leg self-reports.

Scope guard: this story covers only assembly-time usability and the package receipts line in `utils/teamPackageAssembly.js` (plus the finalize call-site wiring if the receipts line needs the included legs' records threaded through `resolveFinalReply`, which already receives the sub-results). It does not change the leg contract (US-FW-102), the artifact-claim rule (US-FW-103), reply grounding, or the generation gate, and it does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-104-content-free-drafting-and-subresult-receipt-propagation.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
