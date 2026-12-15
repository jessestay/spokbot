# US-FW-086 — Package content narration v2: tool-search narration and plan-bookended legs are gaps, not content

**Story:** As a Spokbot user reading a team package, I want legs that are only tool-search narration or only a plan to do the work reported as explicit gaps, so that the assembled package never presents tool-setup chatter or an undelivered promise as the team's finished work.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed sub-result whose text is the re-run 10 CCO tool-search narration (no tools matching the search term, trying a different search term, calling loadToolSchema), When `isUsableSubResult` runs, Then it returns false — in both the story/test shape and the live relay shape.
2. Given an assembled package whose expected CCO leg produced only that tool-search narration, When `assembleTeamPackage` runs, Then the CCO leg is an explicit gap, `complete` is false, and no narration text (including the string "loadToolSchema") appears as package content.
3. Given a completed sub-result in the re-run 10 CMO shape — it opens with a planned-action sentence ("I will draft…"), closes with a planned-action sentence ("I'll draft and post this message as the one-pager"), and the promised deliverable is framed throughout as future work rather than delivered in the text, When `isUsableSubResult` runs, Then it returns false (a plan-bookended leg is a plan, not a deliverable).
4. Given an assembled package whose expected CMO leg produced only that plan-bookended text, When `assembleTeamPackage` runs, Then the CMO leg is an explicit gap and `complete` is false.
5. Given a substantive sub-result that opens and closes with delivered content and contains at most a minor narration sentence in between, When `isUsableSubResult` runs, Then it returns true (the US-FW-082 proportion rule and its guard cases are not regressed).
6. Given the re-run 10 CCO narration as a sub-result, When `buildSubResultPost` runs, Then it returns null (narration never posts as an in-thread milestone).

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-086.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-086.test-harness.mjs`.

`slack-agents/engine/features/us-166-package-content-narration-v2.feature` (BDD) and `slack-agents/engine/tests/package-content-narration-v2.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the fix lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- Tool-search narration is narration: sentences reporting a tool search and its outcome ("no tools matching the search term…", "try a different search term", any sentence whose action is calling `loadToolSchema`) count toward the narration proportion in `isUsableSubResult`, so a leg made only of them is unusable in either sub-result shape.
- Plan-bookend rule: a leg whose first AND last substantive sentences are planned-action narration ("I will draft…", "I'll draft and post…") is a plan for the work, not the work — unusable regardless of the narration proportion of the middle sentences. A leg that delivers content at either end is judged by the existing proportion rule alone.
- `buildSubResultPost` and `assembleTeamPackage` inherit both rules through `isUsableSubResult` with no signature changes.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3), re-run 10, scored FAILS on plan §2 package content quality 2026-12-07 (09:20 driver run). US-FW-085 / US-165 was live-proven in that run (the checkpoint-resume guard fired three times and the run completed with an assembled package instead of dead-lettering), and US-FW-082 / US-162 assembly held — but two legs were included as content that are not work:

- **CCO (exact text, Slack ts 1796657030.157059):** "It appears that there are no tools matching the search term \"slack_post\". Let's try a different search term. I will now call loadToolSchema with the search parameter set to \"slack_post\" again." Only the third sentence matches US-FW-081/084's narration patterns ("I will now…"), so the narration proportion is 1/3 — below the US-FW-082 half threshold — and the leg passed as usable with "gaps: none". US-164 is therefore LIVE-JUDGED and FAILS on this shape: its pattern list does not cover tool-search narration at all.
- **CMO (exact text, Slack ts 1796657029.988819):** opens "I will draft a concise one-pager for the launch…" and closes "I'll draft and post this message as the one-pager." The middle carries a messaging-decision sketch, but the deliverable itself is promised in future tense at both ends and never delivered as a reviewed draft artifact; the leg was included as content. Planned-action patterns today match only "I will now / proceed to / use … to post" phrasings, not "I will draft / I'll draft and post".

**Scope check — recorded-outcome staleness (checked this run, NOT in this story):** re-run 10's CRO leg was irrelevant invented content (staging "Battery C" parity, real-time data sync latency) whose provenance is a recorded outcome returned by the US-165 terminal-checkpoint path. Judging topical relevance of a leg against the originating directive is a grounding-layer question (the assembly layer receives sub-results and a deliverable label, not the directive's source corpus), so it does NOT belong in this story; it stays queued as its own fix-loop candidate (CRO relevance / recorded-outcome staleness). Likewise out of scope: the two placeholder-task (123 / 456) Vikunja comments carrying ungrounded claims — a delegation-execution defect, not an assembly defect. This story also does not re-post R-CEO-2 — re-run 11 follows only after this fix lands and verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-086-package-content-narration-v2.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
