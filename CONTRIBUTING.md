# Contributing to Spokbot

Work on the framework is organized as **user stories**. Every story
is a self-contained unit of work that a contributor who was not in
the room can accept and finish from the story file alone.

## Accepting a story

1. Pick a story file from `stories/`. Its **difficulty score**
   (story points) sizes the work before you commit to it.
2. Read the whole story: the statement (As a / I want / so that),
   the acceptance criteria, and the Tests paragraph, which names
   the BDD feature files and unit tests attached to the story.
3. The **acceptance criteria are the contract**. If a criterion is
   ambiguous, ask before starting — do not guess at the contract.

## Working a story

The framework's order is BDD before TDD (see
`slack-agents/engine/userStories.js`, the story registry):

1. **Tests first.** Write or extend the story's BDD feature file
   (`slack-agents/engine/features/`) and unit tests
   (`slack-agents/engine/tests/`, `slack-agents/tests/`, or the
   framework-level `tests/`) from the acceptance criteria, and
   watch them fail. Do not continue past red tests.
2. Implement until the BDD features and the unit tests pass.
3. Keep the registry honest: the story's entry must cite the test
   files that prove it, and every cited file must exist.

## The gate

The work counts as done only when:

- the story lint passes (`slack-agents/engine/storyLint.js` over
  the registry — story points, Given/When/Then criteria, and no
  dangling test references), and
- the framework test suites pass (`node --test` over `tests/`, and
  the jest suites under `slack-agents/`), and
- the outcome the story asked for is the outcome that shipped.
  Green tests over the wrong outcome is not done.

New stories also carry an explicit **Definition of Success**
section — the observable end state that defines "done" — under the
cross-project story standard adopted Dec 11, 2026. Older stories
predate that section; adding one when you work a story is welcome,
and the gap is tracked, not hidden.

## Portability

Cite repo-relative paths in stories, docs, and code. Framework code
resolves its install location through configuration, never a
hardcoded machine path (that is US-FW-002, and its tests enforce
it).
