# US-FW-031 — The PM breaks CEO requirements into assigned user stories

**Story:** As the CEO of the Spokbot team, I want requirements
broken down into assigned user stories by the PM, so that a
content or visual requirement becomes platform-sized stories with
acceptance criteria on the board instead of one vague ask.

**Difficulty:** 3 points.

**Tests:** none — **flagged gap, recorded plainly.** The component
exists (`engine/pm-delegation.js` provides ceoToPm and the role
map; `engine/pm-breakdown.js` implements the breakdown and names
this feature in its header), and the BDD feature exists, but no
automated suite exercises either module. This story therefore
carries BDD only; its fixture-registry entry (US-FW-031) lints
with a no-TDD warning by design, and writing the missing suite is
a step-D follow-up, not something this linking pass invents.
BDD: `engine/pm-breakdown.feature` — referenced from the
fixture-registry entry, which is how the linkage lint links
feature files.

**Background:** F12 step C (story-linking). One of the 3 orphaned
feature files the plan ordered linked or retired; it is linked.
The feature's scenarios: a content requirement spanning X,
Facebook, and TikTok becomes one story per platform with
acceptance criteria, assigned to the CMO and written to Vikunja
as subtasks; a visual requirement becomes feed and stories
stories with dimensions and style, assigned to the CUXO; an
ambiguous requirement gets clarifying questions to the CEO and no
stories until he responds. The production registry receives this
story at its first post-cutover edit; until then the fixture
registry carries it. Criteria mirror the feature's scenarios;
the feature was not rewritten.

**Acceptance criteria:**

1. Given the CEO sends a content requirement via ceoToPm spanning
   X, Facebook, and TikTok, When the PM processes it, Then it
   produces one user story per platform, each with acceptance
   criteria, assigned to the CMO, written to Vikunja as subtasks.
2. Given a visual requirement, When the PM processes it, Then it
   produces feed and stories stories specifying dimensions and
   style, assigned to the CUXO.
3. Given a requirement with missing acceptance criteria, When the
   PM processes it, Then it identifies the gaps, posts clarifying
   questions to the CEO, and creates no stories until the CEO
   responds.
