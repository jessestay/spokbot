# User stories — the standard and the template

Every user story in this tree follows Jesse's story standard
(Nov 28, 2026). A story is complete only when it carries all
three required elements:

1. **The statement, in the exact form:**
   "As a <role>, I want <capability>, so that <outcome>."
   One role, one capability, one outcome the role actually
   cares about. No verdict without its object; no statement
   that could be pasted onto a different story unchanged.
2. **A difficulty score:** story points on the Fibonacci
   scale (1, 2, 3, 5, 8, 13) — the scale the story-registry
   lint (`slack-agents/engine/storyLint.js`) enforces as
   `story_points`. Score the work's difficulty, not its
   importance.
3. **Acceptance criteria, attached:** a numbered list, each
   criterion in Given/When/Then form and testable — a
   criterion nobody could write a test from is not a
   criterion.

A story missing any of the three is not complete and does
not proceed to implementation. The PM (execPM) owns this
standard for the crew: work requests are expected in this
format, malformed requests are returned for rework rather
than passed on, and the PM reviews stories against this
standard and teaches it. Stories are also written
tests-first (Nov 20 BDD/TDD rule): the BDD feature and TDD
suite named in the story are authored from the acceptance
criteria before implementation, and RED is the correct
state for unbuilt work.

## Template — start every new story from this

```markdown
# US-FW-NNN — <short title naming the capability>

**Story:** As a <role>, I want <capability>, so that
<outcome>.

**Difficulty:** <1|2|3|5|8|13> points.

**Tests:** `<BDD feature path>` (BDD) and `<TDD test path>`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the implementation lands. <One line on the contract
the tests pin.>

**Background:** <Why this story exists: the direction,
incident, or finding it comes from, with dates. What exists
today, and what does not.>

**Acceptance criteria:**

1. Given <context>, When <action>, Then <observable
   outcome>.
2. Given <context>, When <action>, Then <observable
   outcome>.
```
