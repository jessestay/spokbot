# US-FW-081 — Sub-results return in-thread and assemble into the final team package

**Story:** As a Spokbot user who handed the crew a multi-step job, I want each specialist's result posted as a milestone in the job's own thread and the final reply assembled from those results with receipts and any failed leg named as a gap, so that I can see the team work and its proof in one place instead of scattered top-level posts and a one-line fallback.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-161-team-package-assembly.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-081.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-081.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/team-package-assembly.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
planned module `slack-agents/utils/teamPackageAssembly.js` lands.
The contract the tests pin:

- `buildSubResultPost({ originChannel, originTs, subResult })` —
  returns `{ channel, threadTs, text }` for posting a specialist's
  milestone, always threaded to the originating directive
  (`threadTs` is the directive's ts, never null), or null when the
  sub-result is not usable, so narration never posts as a milestone.
- `isUsableSubResult(subResult)` — a sub-result is usable only
  when it completed and carries substantive text: empty text,
  planned-action narration ("I will now…"), and schema narration
  ("I have loaded the schema for…") are not usable.
- `assembleTeamPackage({ deliverable, expectedSteps, subResults, receipts })`
  — returns `{ text, complete, gaps, includedAgentIds }`: one
  section per usable completed sub-result naming its agent, a
  receipts line naming the backing tools, and one explicit gap
  entry (and a gap line in the text) for every expected specialist
  leg that failed, is missing, or produced only an unusable result.
  `complete` is true only when there are no gaps and at least one
  sub-result was included. Unusable text never appears as package
  content.
- `shouldClaimAsDirective(message, { knownSubResultTs })` — false
  for a crew-authored sub-result message (a crew agent id as
  author, or a ts recorded as a sub-result post), even when it
  landed top-level; true for a human-authored directive. This is
  the guard that stops the self-trigger loop in which a sub-agent's
  own reply is claimed as a brand-new directive.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
re-run 5, scored FAILS on plan §2 team-work shape 2026-12-06
(03:20 driver run). The US-FW-079 decomposition fired live —
Exec PM delegated to cro, cmo, and cco, Vikunja tasks were
auto-created — but: the CMO leg timed out on both local legs and
produced no sub-result, and nothing reported that gap; the CRO
and CCO replies landed as TOP-LEVEL channel messages instead of
in the prompt's thread (CRO's a shallow timeline restatement,
CCO's schema narration, not a draft); no milestones appeared
in-thread; and the final validated reply was only the grounding
fallback line ("Directive complete. Work recorded this run:
vikunjaComment."), because the regenerated reply still failed
grounding and no assembly from the sub-results existed. A second
defect rode along: CRO's top-level sub-agent reply was itself
claimed by the poller as a new directive (the self-trigger loop
that then burned US-160 fail-fast cycles). US-FW-079 decomposes
and delegates, US-FW-080 compacts payloads and fails empty steps
fast — neither assembles the team's sub-results into the final
in-thread package, judges sub-result quality, names a failed leg
as a gap, or keeps crew replies from re-entering intake. The
wiring the implementation must make (pinned by the live re-run
of R-CEO-2, not by unit tests alone): the delegation execution
path posts each specialist's result through the threaded-post
builder, the finalize path assembles the final reply with
`assembleTeamPackage` so a failed leg surfaces as an explicit
gap in the same attempt, and the intake paths consult
`shouldClaimAsDirective` before claiming a message.

**Acceptance criteria:**

1. Given a completed specialist sub-result and the originating directive's channel and ts, When `buildSubResultPost` runs, Then it returns a post addressed to that channel with `threadTs` equal to the directive's ts, so the milestone lands in the job's thread and never as a top-level channel message.
2. Given a sub-result that is empty, still in a failed state, planned-action narration, or schema narration, When `isUsableSubResult` runs, Then it returns false; and Given a completed sub-result carrying substantive work text, When `isUsableSubResult` runs, Then it returns true.
3. Given usable completed sub-results from the expected specialists and ok receipts backing them, When `assembleTeamPackage` runs, Then the package text includes a section for each included specialist naming that agent and a receipts line naming the backing tools, and `complete` is true with no gaps.
4. Given an expected specialist leg that failed or is missing (the re-run 5 CMO timeout shape), When `assembleTeamPackage` runs, Then that leg appears as an explicit gap entry and a gap line in the package text naming the agent, and `complete` is false — the gap is reported, never silently omitted.
5. Given an expected specialist leg whose only sub-result is unusable narration (the re-run 5 CCO schema-narration shape), When `assembleTeamPackage` runs, Then that leg is counted as a gap, its narration text does not appear as package content, and `complete` is false.
6. Given a crew-authored sub-result message that landed top-level (the re-run 5 CRO reply shape, a crew agent id as author or a ts recorded as a sub-result post), When `shouldClaimAsDirective` runs, Then it returns false so the reply is never claimed as a new directive; and Given a human-authored message, When `shouldClaimAsDirective` runs, Then it returns true.

## Tracking

- GitHub: `stories/US-FW-081-in-thread-team-package-assembly.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
