# US-FW-076 — A create-from-idea task is never resolved as a locate-an-existing-file task

**Story:** As a Spokbot user, I want a task that asks the crew to create a deliverable from an idea to be treated as creation work that gets decomposed, delegated, or drafted, so that I get the deliverable I asked for instead of a reply saying the file could not be found.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-156-create-task-intent.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-076.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-076.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/create-task-intent.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED until the
implementation lands. The contract the tests pin:

- `classifyTaskIntent(text)` in the planned module
  `utils/createTaskIntent.js`: a task-shaped ask carrying a
  creation verb (take … from idea, create, write, draft, prepare,
  produce, build, put together) aimed at a deliverable (one-pager,
  draft, document, report, post, plan, brief, summary, proposal)
  classifies as `create`; an ask whose actual request is to find,
  locate, open, or read an existing named artifact classifies as
  `locate`; anything else classifies as `other`. Empty or
  non-string input classifies as `other` and nothing is invented.
- `checkCreateTaskReply(taskText, replyText)` in the same module:
  when the task classifies as `create` and the reply's substance is
  that the named file was not found in the locations checked, plus a
  request to confirm the exact filename or location, the check
  returns a `create_task_misread_as_locate` violation. A reply to a
  create task that reports decomposition, delegation, milestones,
  or a produced draft returns no violation. Replies to locate and
  other tasks are never flagged by this check.
- The wiring the implementation must make (pinned by the live
  re-run of R-CEO-2, not by unit tests alone): Exec PM's
  natural-task path consults the classifier before resolving a
  task, and the finalize/reply-quality path consults
  `checkCreateTaskReply` so a misread reply is regenerated as
  creation work instead of being posted as a completion.

**Background:** Persona campaign scenario R-CEO-2 (Gate 3),
scored FAILS on its re-run 2026-12-03 (17:20 driver run): the
prompt "Take the launch one-pager from idea to reviewed draft by
Friday." was genuinely executed by Exec PM (real tool work:
fileList on the workspace root and on a `drafts` directory), and
the validated reply reported that the "launch one-pager" file was
not found in the locations checked and asked the user to confirm
the exact filename or location. The prompt asked for a document
to be created from an idea; nothing in it named an existing file.
The PM treated a creation task as a locate task and closed it
with a clarification request — no decomposition, no delegation
to CRO/CMO/CCO, no milestones, no draft. This is the same family
as R-CEO-1 re-run 2's capability-disclaimer clarification (a
task-shaped ask resolved by asking the user a question instead of
doing the work), in a new shape: the file-search tools gave the
model a plausible-looking path that never passes through task
understanding. The US-FW-075 recovery defect did NOT recur in
that run — claim and execution text matched and the execution
was real — so this is a distinct defect needing its own guard:
task intent must be classified deterministically, and a
locate-shaped answer to a create-shaped task must be caught
before it posts.

**Acceptance criteria:**

1. Given the R-CEO-2 prompt "Take the launch one-pager from idea to reviewed draft by Friday.", When `classifyTaskIntent` runs, Then it returns `create`.
2. Given a task with a creation verb aimed at a deliverable (for example "Draft a launch announcement post", "Prepare a summary brief of the options", "Write the onboarding document"), When `classifyTaskIntent` runs, Then it returns `create`.
3. Given a task whose request is to find or read an existing artifact (for example "Find the Q3 report file and summarize it", "Open the roadmap document and tell me the dates"), When `classifyTaskIntent` runs, Then it returns `locate`, not `create`.
4. Given an empty or non-string task text, When `classifyTaskIntent` runs, Then it returns `other` and invents nothing.
5. Given a create task and a reply whose substance is that the named file was not found and the user should confirm the exact filename or location, When `checkCreateTaskReply` runs, Then it returns a `create_task_misread_as_locate` violation.
6. Given a create task and a reply that reports the work decomposed or delegated, milestones, or a draft produced, When `checkCreateTaskReply` runs, Then it returns no violation.
7. Given a locate task and a reply reporting the file was not found, When `checkCreateTaskReply` runs, Then it returns no violation — an honest not-found answer is correct for a locate task.
8. Given the R-CEO-2 shape end to end (create-from-idea prompt, agent searches for an existing file of that name, reply asks for the filename), When the reply check runs, Then the misread is flagged so the reply cannot post as a completion.

## Tracking

- GitHub: `stories/US-FW-076-create-task-not-a-locate-task.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
