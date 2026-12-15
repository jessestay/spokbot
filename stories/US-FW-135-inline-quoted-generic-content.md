# US-FW-135 — A leg that quotes its artifact content inline in its returned text is judged on that quoted content's subject substance, not on the quote's mere existence

**Story:** As a Spokbot user who asked the Exec PM for a team deliverable, I want a leg whose returned text quotes its written artifact's content inline judged on the quoted content itself — generic subject-free prose quoted inline assembles as a gap, while quoted content carrying the task's distinctive subject terms assembles as content — so that quoting weak work inline can never launder it into the team package.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed messaging leg whose returned text quotes its judged artifact content inline (the re-run 29 CMO shape: the leg's text contains the messaging file's sentences verbatim — "The launch one-pager should be reviewed by Friday. Timely communication and meeting deadlines are crucial for a successful launch." — 130 bytes of generic deadline prose with no Spokbot, no audience pain points, and no positioning), When its usability is judged by `isUsableSubResult` with the task text supplied, Then it is not usable — the inline-quoted content is judged with the distinctive-subject standard (at least two distinctive subject terms of the task, excluding generic deliverable and instruction vocabulary), and generic quoted prose fails it.
2. Given the same re-run 29 leg, When the team package is assembled, Then the leg is not included, it appears as a gap with reason `unusable`, the package is not complete, and the quoted generic sentence ("Timely communication and meeting deadlines are crucial") does not appear as package content.
3. Given a completed leg whose returned text is only the inline quote of its generic judged content (no framing or claim sentence at all), When its usability is judged with the task text supplied, Then it is not usable — a bare quote of generic content is not content.
4. Given a completed leg whose returned text mixes one claim sentence with an inline quote of the same generic judged content, When its usability is judged with the task text supplied, Then it is not usable — adding a claim around a generic quote does not cure it.
5. Given a completed leg whose returned text quotes inline a genuine deliverable body carrying the task's distinctive subject terms and audience pain points, When its usability is judged and the team package is assembled, Then it is usable and included — inline quoting of real work remains a legitimate leg.
6. Given a completed leg whose returned text quotes inline the generic re-run 29 content, When its usability is judged with NO task text supplied at all, Then the inline-quote subject judgement makes no judgement (the leg is judged by the other rules alone) — subject relevance is task-scoped, following the standing WR-i contract.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-135.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-135.test-harness.mjs`.

`slack-agents/engine/features/us-215-inline-quoted-generic-content.feature` (BDD) and `slack-agents/engine/tests/package-inline-quoted-content.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- Inline quote detection: a leg's returned text quotes its judged artifact content inline when at least one substantive sentence of the judged content appears in the leg's text (normalized comparison), and the quoted sentences are not merely a claim, framing, or file-pointer sentence.
- When an inline quote is present and a task text is supplied, the quoted content is judged with the US-214 distinctive-subject standard already used for claim-only legs (`claimContentIsOnSubject`: at least two distinctive subject terms of the effective task, excluding generic deliverable terms and instruction terms). Failing that standard makes the leg unusable, so assembly reports an `unusable` gap and the quoted text never appears as package content.
- The judgement lives in `utils/teamPackageAssembly.js`, inside `isUsableSubResult` — no new module, no change to `judgeLegArtifact`'s completion contract.
- Scope guard: assembly/usability layer only. This story does not build a regeneration/retry loop, does not change the finalize read-back wiring, and does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging, and not in the same cycle as the staging copy lands (the standing same-minute copy/post lesson).

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 29 (scored FAIL on plan §2 in the 2026-12-14 05:20 driver run). US-FW-134 / US-214's diary half was live-proven: the drafting artifact assembled as a gap. But the package's only included leg was the CMO leg, whose file (`slice2/team/one-pager-messaging.txt`, rewritten in re-run 29, 130 bytes, read back in the 05:20 run) is two generic sentences — "The launch one-pager should be reviewed by Friday. Timely communication and meeting deadlines are crucial for a successful launch." — with no Spokbot, no pain points, and no positioning decisions. The leg quoted that content inline in its package text, so it assembled on the quoted content, not on a claim.

Why the current judges miss it: US-214's strict distinctive-subject check (`claimContentIsOnSubject`) fires only for claim-only leg texts; a leg that quotes its content inline is not claim-only, so it is judged by the looser artifact overlap rule (`isOffSubjectDraft`), under which the generic file's shared deliverable vocabulary (launch, one-pager, reviewed, Friday) alone clears the two-term bar. Quoting content inline must not lower the bar the content itself has to clear: the quoted content is the leg's content, and it is judged as such.

## Tracking

- GitHub: `stories/US-FW-135-inline-quoted-generic-content.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
