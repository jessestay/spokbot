# US-FW-082 — The final reply is the assembled team package on every path, and named-tool claims need receipts

**Story:** As a Spokbot user who handed the crew a multi-step job, I want the final reply to be the assembled team package whenever specialist sub-results exist, with mixed narration judged unusable and any tool the reply names backed by a matching receipt, so that a successful-looking reply cannot hide the team's work, its gaps, or a tool claim that never happened.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-162-final-package-and-named-tool-grounding.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-082.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-082.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/final-package-named-tool.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands. The contract the tests pin:

- `resolveFinalReply({ replyText, deliverable, expectedSteps, subResults, receipts })`
  in `utils/teamPackageAssembly.js` — when a run carries specialist
  sub-results, the final reply IS the assembled package (the
  `assembleTeamPackage` text), on the success path as well as the
  grounding-fallback path: returns `{ text, usedPackage: true, complete, gaps, includedAgentIds }`.
  When a run carries no sub-results, the reply passes through
  unchanged: `{ text: replyText, usedPackage: false }`.
- `isUsableSubResult` tightening (same module) — usability is judged
  per sentence: a completed sub-result whose text is narration in
  half or more of its sentences (planned-action or schema narration,
  mixed with at most a thin substantive opener) is NOT usable. A
  sub-result that is mostly substantive work with at most a minor
  narration sentence remains usable.
- Named-tool grounding in `utils/replyGrounding.js` —
  `checkReplyGrounding` gains a `named_tool` violation family: a
  reply that claims work was done using / via a specific named tool
  (an identifier such as `mcp_slack_slack_post_message`, `slackPost`,
  or `vikunjaComment`, in a "using the <tool> tool" / "via <tool>" /
  "used <tool> to" shape) requires an ok receipt whose tool matches
  that name exactly. A failed receipt does not back the claim. A
  sentence that says the named tool is NOT available / not granted /
  could not be used is an honest limitation report, not a claim, and
  is never a violation.

The wiring the implementation must make (pinned by the live re-run
of R-CEO-2, not by unit tests alone): `engine/directiveFinalize.js`
calls `resolveFinalReply` for EVERY completed run that carries
sub-results — not only when grounding reduced the reply to the
factual fallback line — and the reply-grounding check runs over the
reply the same way it does today, now including named-tool claims.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
re-run 6, scored FAILS on plan §2 final-package shape 2026-12-06
(09:20 driver run). US-FW-081 / US-161 was live-proven in that run:
decomposition delegated to cro / cmo / cco, milestones landed
IN-THREAD for the first time, and the self-trigger guard held. But
the final reply was still not the assembled package: grounding
caught planned-action narration, the regenerated reply was
accepted, so finalize never took the `assembleTeamPackage` path —
US-161 wires package assembly only where grounding reduces the
reply to the factual fallback line. The accepted final reply also
claimed the one-pager "has been shared with the team using the
mcp_slack_slack_post_message tool" — no such execution exists in
the run's receipts (fileList fail + fileWrite ok), and the CCO
sub-result itself stated that tool "is not granted for this
session": the existing claim rules judge generic action verbs, not
a specifically named tool. And sub-result quality stayed weak:
CRO's milestone was mostly planned-action narration ("I will
search for industry reports…") that `isUsableSubResult` accepted
because it opens with one substantive not-found sentence — the
current check rejects a result only when a narration pattern
appears anywhere in a short text, and in practice mixed
narration/substance posts pass. US-FW-079 decomposes, US-FW-080
compacts and fails fast, US-FW-081 assembles on the fallback path —
none makes the package the final reply on the success path, none
grounds a named-tool claim, and none judges mixed narration by
proportion.

**Acceptance criteria:**

1. Given a completed run carrying specialist sub-results and a reply text that passed grounding on its own (the re-run 6 success-path shape), When `resolveFinalReply` runs, Then it returns `usedPackage: true` and text equal to the assembled team package, with one section per included specialist and the receipts line.
2. Given a completed run carrying specialist sub-results where one expected leg failed or produced only narration, When `resolveFinalReply` runs, Then the returned package text names that leg as an explicit gap and `complete` is false.
3. Given a completed run carrying no specialist sub-results, When `resolveFinalReply` runs, Then it returns `usedPackage: false` and the original reply text unchanged.
4. Given a completed sub-result whose text opens with one substantive sentence and is then mostly planned-action narration (the re-run 6 CRO shape — narration in half or more of its sentences), When `isUsableSubResult` runs, Then it returns false; and Given a completed sub-result that is mostly substantive work with at most one minor narration sentence, When `isUsableSubResult` runs, Then it returns true.
5. Given a reply claiming work was shared "using the mcp_slack_slack_post_message tool" and ok receipts naming only other tools (the re-run 6 shape: fileWrite ok, fileList failed), When `checkReplyGrounding` runs, Then it reports a `named_tool` violation; and Given an ok receipt whose tool is exactly the named tool, When `checkReplyGrounding` runs, Then there is no `named_tool` violation.
6. Given a reply stating a named tool "is not granted for this session" / is not available, When `checkReplyGrounding` runs, Then there is no `named_tool` violation — an honest limitation report is never punished.

## Tracking

- GitHub: `stories/US-FW-082-final-package-on-every-path.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
