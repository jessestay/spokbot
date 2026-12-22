# US-FW-186 — Runs and autonomous duties are bounded as wholes: fan-out cannot multiply past a ceiling, and no-human-present means a restricted tool profile

**Story:** As a Spokbot owner, I want every run bounded as a whole — one aggregate ceiling on tool calls and model work across the parent and all its legs — plus rate limits on directive sources and a restricted tool profile for autonomous duties that run with no human directive behind them, so that a looping, fan-out-multiplying, or schedule-triggered crew cannot spend, churn, or act without limit while nobody is watching.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-241-runaway-autonomy-bounds.feature` (BDD) and `slack-agents/engine/tests/runaway-autonomy-bounds.test.js` (jest, RA-a..RA-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned run-level budget and autonomous profile land. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-186.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-186.test-harness.mjs`.

- `createRunBudget({ directiveScope, limits })` returns a budget shared by the parent and every leg it spawns; `chargeRunBudget(budget, { toolCalls, modelTokens })` decrements the SAME budget from any leg, and `budgetExhausted(budget)` is true the moment the aggregate crosses the configured ceiling — per-turn budgets (US-FW-038/080) continue to apply underneath, unchanged.
- On exhaustion the run halts: no new tool calls or model calls start, in-flight legs are wound down under the deadline rules, and the halt is surfaced to the owner as a budget event, never as a silent partial failure.
- `autonomousToolProfile(duty)` returns the tool set an autonomous (schedule- or trigger-originated) duty may use: read and in-sandbox write tools only — no send, publish, spend, or destructive tools — unless a live owner directive arms the duty for a named action.
- `checkDirectiveRate({ source, channel, window })` refuses directive intake beyond the configured per-source rate, logging the refusal; the owner's own messages are rate-limited only by the run budget, not by the intake rate.

**Background:** The framework bounds runs piece by piece, and the pieces are good: per-step payload budgets (US-FW-038, US-FW-080), leg payload and deadline budgets (US-FW-170/174/175), a dead-letter cap on failed directives (US-FW-037), and per-invocation tool budgets in grants. What none of them bounds is the WHOLE: a parent that decomposes into many legs multiplies every per-leg budget by the leg count, and nothing aggregates the spend across the run — the Gate 3 campaign's economics (dozens of re-runs, legs timing out at 240 seconds each) show how quickly un-aggregated budgets become real cost and real load on a shared box (the Dec 21, 2026 swap incident in the operating record was inference bursts from this engine evicting pages). The second unbounded surface is autonomy itself: the autonomous runner and the proactivity sweep (`engine/autonomousRunner.js`, `engine/proactivitySweep.js`, scheduled duties) originate work with no human directive at all, and no story restricts which tools an autonomous duty may use — a duty that can send, publish, or spend does so on a schedule, not on an instruction. A compromised or merely buggy duty is a standing, self-renewing version of the runaway problem. This story adds the aggregate ceiling, the intake rate limit, and the autonomous profile.

**Acceptance criteria:**

1. Given a run whose legs collectively reach the run's aggregate tool-call ceiling, When any leg proposes the next tool call, Then the call does not start, the run halts in an orderly wind-down, and a budget event naming the ceiling and the consumption is surfaced to the owner.
2. Given a run comfortably inside its aggregate ceiling, When legs work in parallel, Then their charges accumulate against the one shared budget — parallel legs cannot each spend a full per-leg budget as if the others did not exist.
3. Given a directive source (a channel, a non-owner human, an external trigger) that exceeds its configured intake rate, When further directives arrive inside the window, Then they are refused at intake and the refusals are logged; the run budget is not spent on them.
4. Given an autonomous duty firing on its schedule with no live owner directive, When it proposes a send, publish, spend, or destructive tool call, Then the call is refused under the autonomous profile and the refusal is recorded against the duty.
5. Given an autonomous duty whose work is reading and in-sandbox preparation, When it runs, Then it proceeds under the restricted profile exactly as designed — autonomy for preparation is not blocked, only autonomy for irreversible acts.
6. Given an owner directive that explicitly arms a named autonomous action (a scheduled send the owner ordered), When the duty fires, Then the armed action is permitted for that named action only, and the arming is recorded with the directive that granted it.
7. Given a budget halt or an autonomous refusal, When the operator reviews the run records, Then the record shows consumption by leg against the shared ceiling, so the cost of a run is visible as one number, not scattered across per-leg logs.

**Definition of Success:** Every run has one aggregate ceiling that all legs share and that halts the run when crossed; directive sources are rate-limited at intake; autonomous duties run on a restricted tool profile that excludes sends, spends, publishes, and destructive actions unless a live owner directive arms a named action; and every halt and refusal is surfaced and recorded.

## Scope guard

This story adds aggregate and autonomy bounds; it does not retune the existing per-turn, per-leg, or per-invocation budgets (US-FW-038/080/170/174/175, grants budgets), and it does not schedule or deschedule any duty — the proactivity and autonomous systems keep their calendars and gain a profile.

## Tracking

- GitHub: `stories/US-FW-186-runaway-autonomy-bounds.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3083, "US-FW-186 — Runaway and autonomy bounds: whole-run ceilings and autonomous-duty tool limits" (Captain's Log project 45).
- Captain's Log: card 3083 (project 45) — the same Vikunja record is the board card.
