# US-FW-074 — A morning-briefing ask gets a gathered briefing, not a capability disclaimer

**Story:** As a Spokbot user, I want a morning-briefing ask ("What's the state of everything this morning?") to be answered with a briefing gathered from the crew's known status sources, so that I get one prioritized picture of my morning instead of a disclaimer saying the crew cannot check anything.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-154-morning-briefing-gathering.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-074.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-074.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/morning-briefing.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands. The contract the tests pin:

- `isMorningBriefingRequest(text)` recognises a briefing ask
  (state-of-everything / morning-briefing phrasings, with or
  without an engine header) and nothing else: ordinary tasks,
  specific questions, and greetings are not briefing asks.
- `BRIEFING_SOURCES` names the crew's known status sources for
  this ask — the standup state, the Vikunja board, and the open
  decisions awaiting the user — so "gather" has a defined meaning
  instead of depending on what a model happens to try.
- `buildMorningBriefing({ sources })` builds the deterministic
  briefing from injected source data: blockers and user-owned
  decisions first (prioritized), then current work; a source that
  is unavailable is named as unavailable for that source only;
  when every source is empty the briefing says so honestly and
  names what was checked. It never asks the user to clarify what
  "everything" means and never dumps raw metrics or scorecards.
- `checkBriefingReply(replyText)` flags the failure shapes this
  story exists to prevent — `capability_disclaimer` (claiming no
  access to real-time data / external systems) and
  `clarification_only` (asking the user to specify files, URLs,
  or tools instead of gathering) — and is silent on a real
  briefing, including the deterministic briefing this module
  builds, so that briefing can serve as the fallback.

**Background:** Persona campaign scenario R-CEO-1 (Gate 3),
re-run 2, scored FAILS 2026-12-02 (17:20 run): asked "What's the
state of everything this morning?", Exec PM replied that it has
no access to real-time data or external systems to check the
"state of everything" without specific files, URLs, or tools,
and asked the user to clarify (status files / website checks /
Slack messages / Vikunja progress). No briefing was delivered.
The disclaimer is also factually wrong in this tree: the crew
has known status sources — the hourly standup state
(engine/standup.js builds from agent health + engine gaps), the
Vikunja board the Exec PM owns, and the open decisions queue —
and earlier campaign exercises proved the crew reading each of
them. The three R-CEO-1 attempts failed three different ways
(generation-failure text posted as a completion, US-FW-072,
fixed; a stale tool-fetched instruction obeyed as the task,
US-FW-073, fixed; now a capability disclaimer instead of
gathering), and each fix has been at the deterministic layer
rather than hoping a small local model improvises correctly.
This story is that layer for the briefing ask, in the same
family as US-FW-051's conversational-reply short-circuit and
US-FW-063's deterministic memory-inspection reply: classify the
ask, gather from the known sources, post a briefing whose shape
is guaranteed, and let a failed gather fall through to the
normal agent path instead of stalling.

**Acceptance criteria:**

1. Given the persona prompt "What's the state of everything this morning?" (with or without an engine header), When it is classified, Then it is recognised as a morning-briefing request.
2. Given an ordinary task, a specific factual question, or a greeting, When each is classified, Then none is recognised as a morning-briefing request.
3. Given the known status sources for a briefing ask, When they are enumerated, Then they include the standup state, the Vikunja board, and the open decisions awaiting the user.
4. Given source data containing a blocker, a decision only the user can make, and routine current work, When the briefing is built, Then it names the blocker and the decision before the routine work, surfaces the decision as the user's to make, and contains no raw scorecard metrics.
5. Given a source that is unavailable, When the briefing is built, Then that source is named as unavailable for that source only, the rest of the briefing is still delivered, and the briefing contains no general claim of having no access to external systems.
6. Given every source empty, When the briefing is built, Then it states that nothing pressing was found and names the sources it checked, without asking the user to clarify the ask.
7. Given a candidate reply that claims no access to real-time data or external systems, or that asks the user to specify files, URLs, or tools instead of gathering, When the briefing quality check runs, Then it flags capability_disclaimer and clarification_only violations respectively.
8. Given the deterministic briefing built from source data, When the briefing quality check runs on it, Then it reports no violations, so the deterministic briefing can serve as the reply and as the fallback for a model reply that fails the check.

**Extension (2026-12-03, R-CEO-1 re-run 3 gap):** re-run 3 delivered a briefing for the first time, but its blockers arrived as raw per-agent failure counts and truncated [engine] gap lines — the internal scorecard plan §2 bars. Criteria 9–11 below cover source-content sanitizing; tests MB-i…MB-l pin them.

9. Given standup blockers carrying per-agent failure counts (e.g. "cto: degraded, 98 failed directives"), When the briefing is built, Then each blocker is stated in plain language naming the affected Bot and that its directives are having trouble, with no counts and no "failed directives" tally.
10. Given a blocker that is a raw engine-gap line (an "[engine]" tag, a gap-type code, or a file path), When the briefing is built, Then that raw line never appears in the briefing — it is omitted or replaced by a plain-language summary containing no tag, code, or path.
11. Given a briefing with content but no user-owned decisions waiting, When the briefing is built, Then it states explicitly that no decisions are waiting for the user; and given any candidate reply containing raw failure counts, an "[engine]" line, or a file path presented as status, When the briefing quality check runs, Then it flags a raw_metrics violation — and the sanitized deterministic briefing passes its own check.

## Tracking

- GitHub: `stories/US-FW-074-morning-briefing-gathering.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
