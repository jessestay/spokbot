# US-FW-079 — Exec PM decomposes a multi-step task and executes the delegation before replying

**Story:** As a Spokbot user handing the crew a multi-step job, I want Exec PM to break the job into pieces, actually delegate the specialist pieces to the Researcher, the CMO, and the CCO, and report real milestones, so that I get team work the way a Grok Bot team works, instead of one Bot narrating future intentions and claiming actions that never happened.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-159-execpm-team-decomposition.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-079.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-079.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/task-decomposition.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
planned module `slack-agents/utils/taskDecomposition.js` and its
wiring into Exec PM's task path land. The contract the tests pin:

- `decomposeCreateTask(text)` in the planned module: a task that
  the US-FW-076 classifier reads as `create` AND that is
  multi-step in shape (a deliverable that needs inputs gathered,
  messaging shaped, and a draft produced and reviewed — the
  R-CEO-2 shape) decomposes into an ordered plan whose specialist
  steps are assigned to cro (research/inputs), cmo
  (audience/messaging), and cco (draft/production), with a
  coordination/review step kept by execPM. A task that is not
  create-intent, or a single-step create task, returns null —
  nothing is decomposed and no delegation is invented.
- `buildTeamDelegationMessages(plan, { fromAgentId })` returns
  one delegation message per specialist step, each in the exact
  `[from: <sender> → <target>] <task>` shape the receiving agent's
  shared delegation-header parser accepts for that agent and no
  other (the US-FW-052 message-shape contract, reused).
- `checkTeamWorkReply(replyText, { receipts, subResults })`
  returns violations for the two reply defects R-CEO-2 re-run 3
  shipped: `planned_action_narration` when the reply's substance
  is future-intent narration ("I will now proceed to delegate…",
  "I will now load the schema for…") instead of completed work,
  and `unbacked_action_claim` when the reply claims a completed
  action (posted a message, created the deliverable, delegated
  the work) that no ok receipt and no completed sub-result backs.
  A claim backed by a matching ok receipt or a completed
  sub-result from the named agent returns no violation, and an
  honest reply that reports only what happened returns none.
- The wiring the implementation must make (pinned by the live
  re-run of R-CEO-2, not by unit tests alone): Exec PM's task
  path runs the decomposition before generation and executes the
  specialist delegations through the relay (the US-FW-052
  execution path) so completed sub-results exist before the
  reply is written, and the finalize/reply-quality path consults
  `checkTeamWorkReply` so a narration-only or unbacked-claim
  reply is regenerated or falls back instead of posting as a
  completion.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
scored FAILS on re-run 3, 2026-12-05 (13:20 driver run) — the
first R-CEO-2 attempt ever to complete, after the staging
latency fix (300s local-attempt cap) and the bench-proven
default model landed. The execution stack is therefore proven;
what failed is the team-work shape plan §2 requires. Exec PM's
validated reply to "Take the launch one-pager from idea to
reviewed draft by Friday." decomposed nothing and delegated
nothing: no cro/cmo/cco sub-execution exists in the poller log.
The reply's substance was planned-action narration ("I will now
proceed to delegate the work as requested", repeated "I will
now load the schema for…" plans), it claimed a message was
posted in the relevant Slack channel with no slackPost receipt
behind it, and the deliverable (`launch_one_pager.txt`) held one
placeholder sentence — no launch content, no review step.
US-FW-076's create intent WAS followed (a file was created), and
US-FW-052 already executes EXPLICITLY ordered sub-delegations
before generation; the gap here is distinct: nothing decomposes
a multi-step task the user did not pre-decompose, and the
reply-grounding family (action claims, numbers/sourcing,
delegation attribution) has no rule for first-person claimed
completed actions or for narration standing in for work. This
is the Grok Bot parity surface: a Grok Bot team handed a
multi-step job visibly splits it, does it, and reports who did
what.

**Acceptance criteria:**

1. Given the R-CEO-2 prompt "Take the launch one-pager from idea to reviewed draft by Friday.", When `decomposeCreateTask` runs, Then it returns a plan whose specialist steps are assigned to cro, cmo, and cco, with a coordination step kept by execPM.
2. Given a multi-step create task in another shape (for example "Prepare the launch announcement: gather the feature facts, shape the message, and draft the post"), When `decomposeCreateTask` runs, Then it returns a plan assigning the gathering step to cro, the messaging step to cmo, and the drafting step to cco.
3. Given a task that is not create-intent (for example "Find the Q3 report file and summarize it") or a single-step create task (for example "Draft a one-line status post"), When `decomposeCreateTask` runs, Then it returns null and no delegation is invented.
4. Given a decomposition plan, When `buildTeamDelegationMessages` runs, Then each specialist step's message parses for its own target agent through the shared delegation-header parser and for no other agent.
5. Given the R-CEO-2 re-run 3 reply shape (planned-action narration as the substance, a claimed channel post with no slackPost receipt, no completed sub-results), When `checkTeamWorkReply` runs, Then it returns both a `planned_action_narration` and an `unbacked_action_claim` violation.
6. Given a reply claiming a completed action that an ok receipt backs (a slackPost receipt for a claimed post, a fileWrite receipt for a claimed file), When `checkTeamWorkReply` runs, Then it returns no `unbacked_action_claim` violation for that claim.
7. Given a reply reporting delegation to a named agent with a completed sub-result from that agent on record, When `checkTeamWorkReply` runs, Then it returns no violation for that report.
8. Given an honest reply that reports only completed, receipt-backed work and no future-intent narration, When `checkTeamWorkReply` runs, Then it returns no violations.

## Tracking

- GitHub: `stories/US-FW-079-execpm-decomposes-and-delegates.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
