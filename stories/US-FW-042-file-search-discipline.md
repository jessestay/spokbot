# US-FW-042 — When a named file is not found, search — never guess a second name

**Story:** As the operator of a Spokbot instance, I want an
agent whose first lookup for a file or result named in its task
misses to list/search the workspace for it — via a native
`fileFind` search tool alongside the existing `fileList` —
instead of guessing further filenames, so that a directive
spends its rounds on evidence it actually located, and "I could
not find it" is a searched conclusion, not a guessed one.

**Difficulty:** 2 points.

**Acceptance criteria:**

1. Given the assembled native tool-loop context
   (`buildNativeContext`), When it is built, Then it carries
   the search-before-guessing instruction.
2. Given a nested sandbox file, When `fileFind` searches by
   name substring, Then it finds the file and returns
   sandbox-relative paths, respects its result cap, and refuses
   traversal/absolutes exactly like its sibling file tools.
3. Given the native toolbox, When its tools are registered,
   Then `fileFind` is registered and reachable by the
   tool-budget shaping — it is not in the always-attached core
   (`fileList` is) — and the instruction names both tools.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-042.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-042.test-harness.mjs`.

`slack-agents/engine/tests/file-find.test.js`
(jest) — pins:

- the assembled native tool-loop context
  (`buildNativeContext` in `slack-agents/utils/anthropic.js`)
  carries the search-before-guessing instruction;
- `fileFind` (in `slack-agents/utils/agentTools.js`, executed
  through `executeTool` so it receipts like every native tool)
  finds a nested sandbox file by name substring, returns
  sandbox-relative paths, respects its result cap, and refuses
  traversal/absolutes exactly like its sibling file tools;
- `fileFind` is registered in the native toolbox (reachable by
  the tool-budget shaping like every other tool — it is not in
  the always-attached core; `fileList` is, and the instruction
  names both).

**Background:** Phase 4 of the soak fix plan (2026-11-21).
Battery C (Phase 3 slice 1) burned 3 of its 4 model rounds
hunting for context files by guessing: `fileList("reports")`,
then `fileRead("status.txt")` and `fileRead("task_status.txt")`,
both failing — under the staging CPU cap that was ~15 minutes
of the run spent on names invented by the model. The sandbox
had the real battery artifacts under different names the whole
time. The discipline is prompt-level (the instruction rides in
the same native context that already tells the model how to
use the tool channel) plus one cheap capability: a recursive
name search with the sandbox's existing traversal discipline,
depth/result caps, and receipted execution.

## Tracking

- GitHub: `stories/US-FW-042-file-search-discipline.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
