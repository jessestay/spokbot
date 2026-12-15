# US-FW-047 — The bundled Postiz tool deletes a published post from the platform itself

**Story:** As a Spokbot operator, I want the Postiz tool
that ships in the default install to delete a published
Facebook post from Facebook itself — not just from Postiz's
own records — and to prove the platform post is gone before
it marks anything deleted, so that a duplicated or mistaken
post on a live Page is removed by a tool call instead of a
fragile browser session, and Postiz and the platform never
disagree about what is live.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-127-postiz-platform-delete.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-047.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-047.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/postiz-tool-delete.test.js`
(jest) — written tests-first; RED until
`slack-agents/utils/postizTool.js` lands. The unit contract
it pins (all transports injected; no network in the suite):

- `deletePublishedPost(postizPostId)` looks the post up via
  the Postiz public API and extracts the channel integration
  and the platform release ID;
- for a Facebook Page post it issues the Graph API
  `DELETE /{page-id}_{post-id}` with the Page token the
  channel already holds;
- it then verifies the platform post is actually gone (the
  platform read reports it unavailable) — the delete call's
  success response alone is never the proof (Jesse's
  post-publication verification rule);
- only after that verification does it mark the Postiz
  record deleted through the public API; if the platform
  post still reads live, it throws and the Postiz record is
  left untouched;
- the tool is configured per install (Postiz base URL + API
  key) and holds no install-specific value in code.

The Gate 4 acceptance test is live, not mocked (launch
driver, TOOL-INTEGRATION TEST ROSTER): the duplicate drill —
publish a throwaway post to the Stay N Alive Page through
Postiz, delete it with the tool, show the platform URL dead
while a control post stays live. A mock-only pass does not
count.

**Background:** Postiz's own delete only unlists its record;
the platform post survives (Postiz's docs say so plainly).
Twice in three days this bit in production: a duplicate
Threads post (Nov 25) no tool could delete, and a duplicate
Facebook post (Nov 27) deleted only through a desktop
browser UI session with trusted mouse events. The full
analysis is the Postiz gap plan (income-growth-engine goal,
files/postiz-gap-plan-2026-11-27.md, item A1). Jesse's
direction, Nov 28, 2026: the tooling ships as a bundled tool
in the default Spokbot install, configured per install —
not as scripts on one server — and it is on the Gate 4
tool-integration test roster by name. Strategy: sidecars on
Postiz's public API (/public/v1); no Postiz fork. Facebook
is the first provider; Threads delete (confirm the
`threads_delete` scope first), then X and Bluesky, are fast
follows in the same tool and are out of scope here.

**Acceptance criteria:**

1. Given a post published through Postiz to a Facebook Page,
   When the operator calls the tool's delete with the Postiz
   post ID, Then the post is deleted on Facebook itself, and
   a read of the platform post afterwards reports it
   unavailable.
2. Given the platform delete call returns success, When the
   verification read still shows the post live, Then the
   tool reports failure and does not mark the Postiz record
   deleted.
3. Given a successful, verified platform delete, When the
   tool finishes, Then the Postiz record is marked deleted
   through the public API, so Postiz and the platform agree.
4. Given a control post on the same Page that was not
   targeted, When the drill runs, Then the control post is
   still live afterwards — the tool deletes exactly the post
   it was given.
5. Given a fresh Spokbot install, When the operator sets the
   Postiz base URL and API key in the tool's config, Then
   the tool works against that install's Postiz with no code
   change and no other install's values present.
6. Given a Postiz post ID that does not resolve to a
   published platform post, When delete is called, Then the
   tool fails with the reason and deletes nothing anywhere.

## Tracking

- GitHub: `stories/US-FW-047-postiz-tool-platform-delete.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 2105, "Spokbot Gate 4 + promotion call" (Captain's Log project 45) is the execution record of record for this tool-integration story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2105 (Spokbot Gate 4 + promotion call, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
