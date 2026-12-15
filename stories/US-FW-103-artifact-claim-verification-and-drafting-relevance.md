# US-FW-103 — Artifact claims are verified against receipts and disk, and drafting legs are subject-judged on their prose

**Story:** As a Spokbot user who asked the Exec PM for a team deliverable, I want a specialist leg that claims it wrote a file to be believed only when a successful file-write receipt for that exact file — and, at assembly, the file itself — back the claim, and a drafting leg to be judged for subject relevance on its prose even when it produced no artifact content, so that an invented product with an invented file can never be packaged as the team's draft.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed leg whose text claims a file was written to a named path (for example "File written to disk at path 'slice2/team/one-pager-drafting.txt'"), When the claim is extracted, Then that exact path is returned as an artifact claim.
2. Given a leg claiming a written file at a named path and carrying no successful fileWrite receipt at all, When its usability is judged, Then it is not usable — the claim is unbacked.
3. Given a leg claiming a written file at a named path whose only fileWrite receipts are failed, or name a different path, When its usability is judged, Then it is not usable — a failed write, or a write of something else, backs nothing.
4. Given a leg claiming a written file at a named path and carrying a successful fileWrite receipt naming that exact path, When its usability is judged without an existence check, Then the claim is backed and the leg stays usable on this rule.
5. Given an assembly-time existence check for the claimed path, When the check reports the file does not exist, Then the leg is not usable even with a successful receipt; When the check reports the file exists, Then the leg stays usable on this rule.
6. Given an unbacked-claim leg among the expected steps, When the team package is assembled, Then the leg appears as an explicit gap and its claim text does not appear as package content.
7. Given a drafting leg (the drafting agent, or a drafting/content role) with no judged artifact content and no task text of its own recorded — the live relay shape — whose prose is about a different product and never carries the directive's subject terms concentrated in any one sentence, When its usability is judged against the assembly task text, Then it is not usable: drafting prose is subject-judged against the assembly task text when the leg's own task text is absent, the way research legs are source-judged.
8. Given a drafting leg with no judged artifact content whose prose carries the directive's subject terms concentrated in at least one non-framing sentence (at least two distinct subject terms of the task text in one sentence), When its usability is judged, Then it stays usable on this rule — on-subject drafting prose is not punished for having no artifact.
9. Given a leg with no artifact claim and no drafting scope, When its usability is judged, Then this story's rules make no judgement — receipt-free non-drafting prose legs and legs without any task text are governed by the existing rules alone.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-103.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-103.test-harness.mjs`.

`slack-agents/engine/features/us-183-artifact-claim-and-drafting-relevance.feature` (BDD) and `slack-agents/engine/tests/package-artifact-claim-drafting.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- `extractArtifactClaims(text)` — the file paths a leg's text claims were written (patterns: "file written to …", "written to disk at path …", "saved to …", "created the file …"), returned as written, in order, de-duplicated.
- Artifact-claim backing, inside `isUsableSubResult` / `assembleTeamPackage`: a claim is backed only by a successful (`ok === true` or status `ok`) fileWrite receipt whose recorded path (argsSummary path/filePath, receipt path, or artifact path) equals the claimed path. When the caller supplies `artifactExists(path)`, a backed claim additionally requires it to return true for the claimed path; without a checker, no existence judgement is made.
- Drafting scope: agent `cco`, or a role matching drafting/content/writing. A drafting leg with no judged artifact content is subject-judged on its prose with concentrated relevance (US-FW-101's rule) against its own task text, falling back to the assembly-supplied task text when the leg recorded none.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 20 (scored FAIL on plan §2 in the 2026-12-11 03:20 driver run). US-FW-102 / US-182 was partially live-proven — the parent ran synthesis-only on sub-result work and the research leg banked its deterministic artifact — but the ONE leg the package included, the CCO drafting leg, was defective in two ways no assembly rule caught:

- **An unverified artifact claim.** The draft claimed "File written to disk at path 'slice2/team/one-pager-drafting.txt'". No such file exists on disk, and the poller log shows no CCO fileWrite at all. Nothing in `utils/teamPackageAssembly.js` extracts a claimed path from a leg's prose or asks whether a receipt — let alone the file — backs it. The US-FW-102 leg contract instructs legs to write their artifact and name it in the reply, which makes a claim of exactly this shape MORE likely, not less: the assembly must now verify the claim the contract invites.
- **A different product, unjudged.** The included draft invents "Customer Service AI", a customer-feedback platform, with no mention of Spokbot. The existing relevance rules missed it by construction: `isOffSubjectDraft` judges only judged artifact content (write-time or read-back content derived from fileWrite receipts — this leg had none), and `isOffSubjectTextLeg` requires the leg's OWN task text, which the live relay shape does not record on the sub-result, so it returns no judgement. US-FW-101 gave research legs a scope-specific assembly rule (source evidence); drafting legs — the leg whose prose IS the deliverable — have no equivalent.

Scope guard: this story covers only assembly-time usability in `utils/teamPackageAssembly.js` — artifact-claim verification and the drafting-prose relevance fallback. It does not change the leg contract (US-FW-102), the research-leg rules (US-FW-101), reply grounding, or the generation gate, and it does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-103-artifact-claim-verification-and-drafting-relevance.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
