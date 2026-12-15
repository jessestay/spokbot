# US-FW-129 — Artifact claims in every written-to-file shape are extracted, and a leg included on a claim has its artifact's content judged

**Story:** As a Spokbot user who asked the Exec PM for a team deliverable, I want a specialist leg whose entire reply is a claim that it wrote a file to have that claim recognized in every written-to-file phrasing, and to be packaged as a gap unless the file's actual content is available at assembly and itself reads as the deliverable, so that a package never presents an unjudged file — or a file full of diary-style narration about writing — as the team's finished work.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed leg whose text says it wrote work to a named file in any of these phrasings — "written the <work> to the file <path>", "written the <work> in the file <path>", or the US-FW-103 forms — When the claims are extracted, Then that exact path is returned as an artifact claim.
2. Given a completed leg whose entire substantive text is an artifact claim (nothing remains after the claim sentences and framing sentences are set aside), backed by a successful fileWrite receipt for the claimed path, but carrying no judged artifact content (no write-time content and no read-back content), When its usability is judged, Then it is not usable — the deliverable sits inside a file no rule has judged.
3. Given such a claim-only leg among the expected steps, When the team package is assembled, Then the leg appears as an explicit gap and its claim sentence does not appear as package content.
4. Given a claim-only leg whose judged artifact content (read-back or write-time) is a genuine on-subject deliverable carrying the task's subject terms, When its usability is judged, Then it stays usable — judged content that reads as the work satisfies the claim.
5. Given a claim-backed leg whose judged artifact content is diary-style meta narration about the act of writing (first-person process narration — sitting at a desk writing, waking up to the task, what the writer plans to do — in at least half its sentences, or opening and closing on planned action), When its usability is judged, Then it is not usable — narration about producing the deliverable is not the deliverable, in a file any more than in prose.
6. Given a leg with substantive prose beyond its artifact claim and a successful fileWrite receipt for the claimed path, When its usability is judged, Then this story's claim-only rule makes no judgement — the prose itself is the deliverable and is governed by the existing prose rules (the US-FW-103 backed-claim shape).
7. Given a leg with no artifact claim at all and substantive prose, When its usability is judged, Then this story's rules make no judgement.
8. Given a claim-backed leg with no task text at all (neither the leg's own nor an assembly task text), When its usability is judged, Then the claim-only half of this story still judges it (a claim-only leg with no judged content is unusable with or without a task text), while the meta-narration half judges judged content on its narration shape alone.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-129.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-129.test-harness.mjs`.

`slack-agents/engine/features/us-209-artifact-content-judging.feature` (BDD) and `slack-agents/engine/tests/package-artifact-content-judging.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- Claim extraction widened: `extractArtifactClaims` also matches "written … to the file <path>" and "written … in the file <path>" (the re-run 23 phrasings), in addition to the US-FW-103 forms. A path still requires a directory separator.
- Claim-only judgement, inside `isUsableSubResult`: a leg is claim-only when it carries at least one artifact claim and, after removing the claim sentences and framing sentences from its text, no substantive sentence remains. A claim-only leg is usable only when it carries judged artifact content (`writtenContent` preferred, then `artifactContent`, per US-FW-090/US-170) — and that content must itself pass judgement.
- Judged-content narration judgement: judged artifact content of a claim-backed leg is judged with the same narration discipline as prose — meta/process narration patterns (first-person diary narration about writing: "I'm writing this from my desk", "I woke up … to the <task>", "here's what I plan to do", "having gone through the process") count toward the narration proportion, and the plan-bookend rule applies to the content's substantive sentences. Content that is at least half narration, or bookended by planned action, is not a deliverable.
- Scope guard: this story covers only assembly-time usability in `utils/teamPackageAssembly.js`. It does not change the finalize read-back wiring (which today only reads back string-argsSummary fileWrite receipts — a separate wiring gap, noted in the background), the leg contract (US-FW-102), or generation-time tool choice, and it does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 23 (scored FAIL on plan §2 in the 2026-12-12 03:20 driver run). The package included all three legs with no gaps, but the CMO and CCO legs' package content was ONLY a file-write claim each — "I have successfully written the one-pager messaging to the file slice2/team/one-pager-messaging.txt" and "I have written the draft of the one-pager in the file slice2/team/one-pager-drafting.txt." — and the files themselves, read back from disk, are diary-style meta narration about writing, not messaging or a draft. Three assembly gaps combined:

- **The claims were never even extracted.** US-FW-103's claim patterns require "written to …" / "saved to …" / "created the file …"; neither re-run 23 phrasing ("written the … to the file …", "written the … in the file …") matches, so the claim-verification rule never fired at all.
- **No judged content, no judgement.** The finalize read-back that supplies `artifactContent` only fires for fileWrite receipts whose argsSummary is a string; the live legs' receipts did not take that shape, and their write-time content was not recorded either — so `judgedContent` was null and every content rule (echo, off-subject, framing-only, content-free) made no judgement by design. The 03:20 scoring run's diagnosis stands: the US-FW-104 content-free rule judged the leg TEXT, and the leg text here is the claim sentence, not the file.
- **Meta narration in a file is unjudged.** Even when judged content IS present, the narration-proportion and plan-bookend rules in `isUsableSubResult` are applied only to the leg's prose text, never to its judged artifact content — a file full of "I'm writing this from my desk…" narration would pass.

US-FW-105 / US-185 was live-clean on its own shape in re-run 23 (no invented-URL failure narrative recurred); this is the adjacent gap that run exposed.

## Tracking

- GitHub: `stories/US-FW-129-artifact-content-judging.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
