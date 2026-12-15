# US-FW-089 — Package receipts come from the run ledger, and echo or off-target legs are gaps

**Story:** As a Spokbot user reading a team package, I want the package's receipts line built only from the run's actual ledger of successful tool executions, and any leg that only echoes its own task instruction or researched an unrelated target reported as an explicit gap, so that the assembled package never credits work that did not happen or presents a copied order or an irrelevant brief as the deliverable.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a run ledger with successful receipts for webFetch and fileWrite, and a sub-result that carries its own receipt claiming fileRead succeeded, When `assembleTeamPackage` builds the package, Then the receipts line names webFetch and fileWrite only — a tool named only by leg-carried receipts or leg prose is never credited.
2. Given an empty run ledger and sub-results carrying their own successful receipts, When `assembleTeamPackage` builds the package, Then the receipts line records that no receipts were recorded for the included sub-results — leg-carried receipts alone never populate the line.
3. Given a completed sub-result whose claimed artifact content, read back, is the leg's own task instruction text (an echo-write), When the leg is judged with its task text supplied, Then it is not usable, and in an assembled package it appears as an explicit gap with none of its text presented as content.
4. Given a completed sub-result whose artifact content differs substantively from its task instruction, When the leg is judged with its task text supplied, Then the echo rule does not reject it — a genuine deliverable written to a file stays usable.
5. Given a completed research leg whose only fetched source is example.com (or another placeholder domain) while the package's task never mentions that target, When the leg is judged with the task text supplied, Then it is not usable, and in an assembled package it appears as an explicit gap.
6. Given a research leg that fetched example.com because the task itself asked about example.com, When the leg is judged with the task text supplied, Then the relevance rule does not reject it.
7. Given a research leg whose fetched source is a target the task is about (for example spokbot.org for a Spokbot launch task), When the leg is judged, Then it stays usable and is included as package content.
8. Given a package whose expected legs are an echo-write leg, an off-target research leg, and a missing leg, When `assembleTeamPackage` runs with the task text and the run ledger supplied, Then all three legs are explicit gaps, `complete` is false, and neither leg's text appears as package content.
9. Given a sub-result judged without any task text supplied, When the echo and relevance rules are evaluated, Then they make no judgement — the pre-existing usability rules apply exactly as before, so no caller that cannot supply a task text regresses.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-089.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-089.test-harness.mjs`.

`slack-agents/engine/features/us-169-package-receipts-echo-relevance.feature` (BDD) and `slack-agents/engine/tests/package-content-quality.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the fix lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- `assembleTeamPackage({ deliverable, expectedSteps, subResults, receipts, taskText })` — the receipts line is built ONLY from `receipts`, the run ledger passed in by the caller. Receipts carried on individual sub-results (`sub.receipts` / `sub.result.receipts`) never contribute tool names to the line. The US-FW-084 affirmative-success rule still applies within the ledger: only `ok === true` or `status === 'ok'` counts.
- `isUsableSubResult(subResult, { taskText } = {})` — with a task text supplied, two additional rejection rules apply. Echo-write: when the sub-result carries read-back artifact content (`artifactContent` on the sub-result or its inner result) whose normalized text equals the normalized task text (the leg's own sub-task text when the sub-result carries one as `taskText`, otherwise the package task text), the leg is not usable. Relevance: when the leg's fetched sources — URLs recorded on its receipts (`url` / `argsSummary`) or cited in its text — are all placeholder domains (example.com / example.org / example.net) and the task text does not mention that domain, the leg is not usable. Without a task text, neither rule fires.
- `assembleTeamPackage` passes its `taskText` through to the usability judgement for every expected leg, so a rejected leg becomes an explicit gap in the existing gap format and its text never appears as a package section.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 13 (2026-12-08, scored FAILS on plan §2 package content quality in the 05:20 driver run). US-162 assembly, gap honesty for a genuinely timed-out leg, US-167, and US-168 all held live — decomposition happened, milestones posted in-thread, and the final reply was the assembled package. Content quality failed three ways, and this story covers all three:

- The package's receipts line read "Receipts: fileRead." In the execution window the successful executions were cro's webFetch and cco's fileWrite; no fileRead execution appears. `assembleTeamPackage` currently builds its receipts line from the run ledger CONCATENATED with every sub-result's own carried receipts, so a tool a leg merely carries (or claims) is credited as run evidence. US-FW-084 fixed which receipts count as success; it did not fix whose receipts count. The ledger the caller passes is the run's record; leg-carried receipts are leg prose by another name.
- The CCO leg reported "The draft content for the one-pager has been written and saved in the file at the path: reports/status.txt." The fileWrite receipt is real and the file exists — but its content, read back in the scoring run, is the delegation instruction text itself ("Take the launch one-pager from idea to reviewed draft by Friday. Produce the actual draft text, not a plan to draft it."), not a one-pager draft. The leg wrote its order into the file and reported the order as the deliverable. Nothing in the assembly path compares a claimed artifact's read-back content against the instruction that produced it.
- The CRO leg fetched https://www.example.com — a real, successful webFetch, so its sourcing was grounded — and produced a "research brief" about the Example Domain documentation page, ending by asking the Exec PM to supply the audience pain points it was itself asked to gather. A real tool execution aimed at an irrelevant placeholder target is not research for the task. This is the CRO example.com candidate queued since re-run 8 and the recorded-outcome staleness candidate, now live-confirmed on a full team run.

Scope guard: this story covers the assembly layer only — whose receipts build the line, and the echo/relevance usability judgements in `utils/teamPackageAssembly.js` with the finalize/poll wiring that supplies the run ledger, the task text, and read-back artifact content to it. It does not change the US-161/162/164/166 usability rules, the gap format, the retry caps, or any agent's generation behavior, and it does not re-post R-CEO-2: re-run 14 follows only after this fix verifies green in staging.

## Tracking

- GitHub: `stories/US-FW-089-package-receipts-echo-and-relevance.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
