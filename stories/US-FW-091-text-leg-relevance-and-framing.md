# US-FW-091 — A text-only leg is relevance-judged on its prose, and a false framing claim does not save it

**Story:** As a Spokbot user reading a team package, I want a specialist leg that produced no artifact judged for relevance on the prose it actually returned — with sentences that merely claim the prose is the deliverable set aside before judging — and such a leg reported as an explicit gap when its prose is off the subject of its own task or is only a claim that the work was provided, so that an off-topic fragment framed as the draft, a generic invention presented as research, and an empty "has been provided" note are never presented as finished specialist work.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed leg with no judged artifact content (no write-time content and no read-back artifact content) whose own task text is present, and whose prose — after setting aside any framing sentence that claims the prose is or provides the deliverable — shares fewer than two distinct subject terms with its own task text (subject terms as US-FW-090 defines them: distinct lowercase content words of four or more letters, stopwords excluded), When the leg is judged with the package task text supplied, Then it is not usable.
2. Given the same leg assembled into a package with the other legs, When `assembleTeamPackage` runs, Then the leg is an explicit gap, its prose does not appear as package content, and the package is not complete.
3. Given a completed text-only leg whose prose is a diary-style fragment off the subject of its task, preceded by a framing sentence presenting it as the initial draft of the deliverable, When the leg is judged, Then it is not usable — the framing sentence's own subject words do not count toward the prose's relevance.
4. Given a completed text-only leg whose prose consists only of a framing claim that the deliverable has been provided (plus at most process narration about a next review step), When the leg is judged, Then it is not usable — a claim that work was provided is not the work.
5. Given a completed text-only research leg whose prose reports a failed fetch and then invents generic content that shares fewer than two distinct subject terms with its own task text, When the leg is judged, Then it is not usable.
6. Given a completed text-only leg whose prose shares at least two distinct subject terms with its own task text, When the leg is judged, Then the text-leg relevance rule does not reject it.
7. Given a completed leg that DOES carry judged artifact content, When the leg is judged, Then the text-leg relevance rule makes no judgement on its prose — the US-FW-089 / US-FW-090 artifact rules govern that leg exactly as before, so a short framing prose line over a genuine on-subject artifact stays usable.
8. Given a completed text-only leg with NO task text of its own, When the leg is judged with only the package task text supplied, Then the text-leg relevance rule makes no judgement — the pre-existing usability rules apply exactly as before (this preserves the US-FW-089 on-target research and messaging shapes, whose fixtures carry no per-leg task text).
9. Given a sub-result judged without any task text supplied at all, When the text-leg relevance rule is evaluated, Then it makes no judgement — the pre-existing usability rules apply exactly as before.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-091.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-091.test-harness.mjs`.

`slack-agents/engine/features/us-171-text-leg-relevance.feature` (BDD) and `slack-agents/engine/tests/package-text-leg-relevance.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the fix lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- The text-leg relevance rule lives in `isUsableSubResult` alongside the US-FW-089 / US-FW-090 task-scoped rules, and fires only when ALL of these hold: a package task text is supplied (the existing gate for the task-scoped family), the leg carries no judged artifact content (the US-FW-090 `judgedContent` precedence — write-time content, else read-back — yields nothing), and the leg carries its OWN task text (`taskText` on the sub-result, as the echo rule already consumes). Subject terms are extracted from the leg's own task text only — never from the package task text — which is what keeps criterion 8's shapes unjudged.
- Judged prose is the leg's normalized text with framing sentences removed. A framing sentence is one that claims the accompanying prose is, or that the deliverable has been, delivered: it matches a deliverable-claim pattern (for example "here is the (initial) draft…", "the … draft … has been provided / written / prepared", "the draft text … has been provided", "this is the … one-pager / draft") and carries no other substantive content of its own. Sentence splitting reuses the assembly module's existing sentence splitter.
- After framing removal: if no prose remains, the leg is unusable (criterion 4's shape is the limiting case). Otherwise count distinct subject terms of the leg's own task text appearing in the remaining prose; fewer than two makes the leg unusable. The rule adds no new exports and changes no gap format: an unusable leg assembles as a gap through the existing path.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 15 (posted 2026-12-08 15:20 driver run, scored FAILS on plan §2 package content quality in the 19:20 driver run). US-FW-090 / US-170 held in its designed shape — but the run produced NO fileWrite artifact from any leg (the package receipts line names only "fileFind"), so US-170's draft-relevance rule, which judges artifact content, correctly made no judgement by its own scope. The package still shipped three defective text-only legs as full included legs, gaps: none:

- The CMO leg's prose is a first-person diary fragment ("I woke up Thursday to a draft blog post I didn't write. It is not perfect. But it is mine…") presented as "the initial draft of the launch one-pager" — off-subject prose under a false framing claim.
- The CRO leg reports a failed fetch and then invents generic pain points (timelines, roles, KPIs) plus an irrelevant shared fact (the user's favorite status color is teal) — no source, none of the task's subject vocabulary, presented as research.
- The CCO leg is empty meta-commentary ("The draft text for the launch one-pager has been provided. The next step… review…") — it provides no draft text and no review; it narrates the process instead of doing the work.

Root mechanism: every relevance judgement in `utils/teamPackageAssembly.js` (US-FW-089 placeholder, US-FW-090 draft relevance) is scoped to artifact content or fetched sources; a leg that returns only prose is judged solely by the narration / planned-action proportion rules, which none of these three shapes trip. This story extends the relevance judgement to that prose — it does NOT stretch US-FW-090's criteria, whose artifact scope stays exactly as written.

Scope guard: this story covers only the assembly layer's text-leg relevance judgement in `utils/teamPackageAssembly.js`. It does not change the US-FW-089 / US-FW-090 artifact rules, the narration or plan-bookend rules, the gap format, the retry caps, or any agent's generation behavior, and it does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-091-text-leg-relevance-and-framing.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
