# US-FW-105 — Failure-narrative legs on invented inputs assemble as gaps

**Story:** As a Spokbot user who asked the Exec PM for a team deliverable, I want a leg whose prose only recounts its own failed tool attempts on inputs that appear nowhere in my request or in that leg's task to be packaged as a gap rather than as content, so that a package never presents an invented-URL failure story as a specialist's finished work.

**Difficulty:** 5 points.

**Acceptance criteria:**
1. Given a completed leg with no judged artifact content, at least one recorded tool execution, and no successful recorded tool execution, whose prose recounts a failed fetch of a URL that appears in neither the leg's own task text nor the assembly task text, When its usability is judged against the assembly task text, Then it is not usable.
2. Given such a failure-narrative leg among the expected steps, When the team package is assembled, Then the leg appears as an explicit gap and its failure narrative does not appear as package content.
3. Given a leg whose failed tool inputs are recorded only in its failed receipts' arguments (not repeated as URLs in its prose) while its prose recounts being unable to retrieve the source, When its usability is judged, Then it is not usable — the invented input is read from the receipts as well as the prose.
4. Given a leg whose prose recounts a failed fetch of a URL that DOES appear in its own task text or in the assembly task text, When its usability is judged, Then this story's rule makes no judgement — an honest failure report about a real, requested input is not an invented-input narrative.
5. Given a leg that mentions a failed tool attempt but also carries at least one successful recorded tool execution, When its usability is judged, Then this story's rule makes no judgement.
6. Given a leg whose prose sounds like a failure narrative but which carries no recorded tool executions at all, When its usability is judged, Then this story's rule makes no judgement — there is no recorded tool work to call failed.
7. Given a leg with judged artifact content, When its usability is judged, Then this story's rule makes no judgement — artifact content is governed by the artifact rules (US-FW-089/090/103/104).
8. Given a failure-narrative leg and no task text at all (neither the leg's own nor an assembly task text), When its usability is judged, Then this story's rule makes no judgement — invented-ness cannot be established without a task text to compare against.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-105.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-105.test-harness.mjs`.

`slack-agents/engine/features/us-185-failure-narrative-leg.feature` (BDD) and `slack-agents/engine/tests/package-failure-narrative.test.js` (jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the implementation lands in `utils/teamPackageAssembly.js`. The contract the tests pin:

- Failure-narrative judgement, inside `isUsableSubResult`: a leg is a failure narrative on invented inputs only when ALL of these hold: (a) no judged artifact content; (b) at least one recorded tool execution (receipts or live `toolResults`, after normalization) and none of them successful; (c) its prose carries failure language tied to a tool attempt (failed / unable / could not fetch, retrieve, access, or load); (d) at least one URL found in its prose or in its failed receipts' recorded arguments appears in neither the leg's own task text nor the assembly task text. Any missing condition means this rule makes no judgement.
- Scope guard: this story covers only assembly-time usability in `utils/teamPackageAssembly.js`. It does not change tool choice at generation time (an agent inventing a URL is a generation-quality matter), the leg contract (US-FW-102), or any other usability rule, and it does not re-post R-CEO-2: the next re-run follows only after this fix verifies green in staging.

**Background:** Gate 3 persona campaign, R-CEO-2 re-run 22 (scored FAIL on plan §2 in the 2026-12-11 19:20 driver run). US-FW-104 / US-184 was live-proven on receipt propagation, but the package still included the CMO leg as content even though its included text only recounts failing to fetch "https://original-request-url/one-pager"; the poller log shows that execution's CMO leg attempting webFetch on https://example.com/one-pager-idea and https://original-request-url/one-pager (all failed) — URLs that appear nowhere in the request or the leg's task. No messaging work was in the included text; the usable messaging artifact on disk came from an earlier retry execution and was not what the package included. The existing placeholder-domain rule (US-FW-089) did not catch this shape: it requires every extracted domain to be a placeholder domain, and "original-request-url" is not one.

## Tracking

- GitHub: `stories/US-FW-105-failure-narrative-leg-inclusion.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
