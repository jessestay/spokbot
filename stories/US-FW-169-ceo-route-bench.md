# US-FW-169 — The CEO/default route is chosen by a CEO-workload bench, not by hand

**Story:** As a Spokbot operator, I want the route that serves the CEO role chosen by an automated bench that runs the CEO's own workload (the R-CEO-2 task plus the directive suite) against the candidate routes and scores every route the way R-CEO-2 is scored, so that the Gate 3 campaign runs on the strongest route the install can actually serve instead of a hand-picked default that fails the scenario repeatedly.

**Difficulty:** 5 points.

**Background:** Gate 3's R-CEO-2 scenario ("Take the launch one-pager from idea to reviewed draft by Friday" — work decomposed and delegated to CRO/CMO/CCO, milestones in-thread, final package with receipts) failed all 36 scored attempts on the staging default route (macf-local-smart = qwen2.5:1.5b-instruct). US-157's bench chooses the default LOCAL model on speed + smoke correctness, and its double-bench pairs (Dec 19–20, 2026) never confirmed a stable winner between the two small local models — speed was never the binding question for the CEO role; CEO-workload capability is. Jesse delegated the route decision to Muse on Dec 20, 2026 ("You decide the best route here"). This story is the bench that makes that decision on evidence: the current default route and the strongest route the staging stack can serve run the SAME CEO tasks, scored with the SAME rubric elements R-CEO-2 is judged on (decomposition and delegation to the named exec roles, executed tool work, plan structure), and the winner becomes the CEO/default route for the Gate 3 campaign.

**Acceptance criteria:**
1. Given two candidate routes, When the bench runs, Then each route receives the identical CEO task set: the directive suite (exact-instruction, tool-call, report-shape) and the R-CEO-2 task verbatim, with a delegation tool naming the CRO/CMO/CCO roles, three samples per task, majority verdict per task.
2. Given a model response to the R-CEO-2 task, When it is scored, Then delegation is credited only for executed delegateTask tool calls to at least two distinct exec roles (CRO/CMO/CCO) with substantive task text — prose that merely echoes the prompt's words never counts as delegation (the US-FW-159 echo lesson).
3. Given a model response to the R-CEO-2 task, When it is scored, Then a plan is credited only when the response carries real structure: at least three delegation calls, or a list of at least three plan items in the reply text.
4. Given both routes' results, When the winner is chosen, Then the route passing more scored legs wins; a tie is broken by lower total latency; if neither route passes any leg, the verdict fails closed (no winner, no config change).
5. Given a bench run completes, When its results are written, Then both routes' per-task scores, latencies, and the verdict are preserved in a results file that later runs can diff (the US-157 observability rule).

## Tests

Tests-first per the build standard: `slack-agents/engine/tests/ceo-route-bench.test.js` drives the scorer and the winner selection with fake clients (RED before the module existed, GREEN after); the live bench itself runs on spokbot-server against the staging gateway/Ollama with preserved JSON results, the same pattern as the US-157 double-bench runner. BDD: `slack-agents/engine/features/us-226-ceo-route-bench.feature`.

- Scope guard: the bench changes no configuration by itself. Adopting the winner into the staging gateway config is a separate, logged step taken only on a confirmed bench verdict.

## Tracking

- GitHub: `stories/US-FW-169-ceo-route-bench.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Vikunja / Captain's Log: Gate 3 route decision, spokbot-launch-driver log (decision delegated by Jesse Dec 20, 2026, 22:25 MST).
