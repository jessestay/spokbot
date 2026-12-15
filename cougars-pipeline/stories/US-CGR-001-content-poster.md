# US-CGR-001: @cougars content poster workflow (n8n)

As the @cougars growth operation, I want the mechanical half of content
posting — picking the next due queue item, enforcing the image gate and
the caption checks, dispatching the post on the existing browser routes,
and recording the result — to run as an n8n workflow on a schedule, so
that the daily flow Jesse ordered on Dec 8, 2026 (8–10 posts/day, ramp
order 22:39–22:41 MST) no longer depends on an LLM cron remembering
every mechanical step, and the LLM layer is left with judgment only
(writing, study, review).

Difficulty: high. Four data tables, two dispatch routes (Browser Arm
extension jobs for text posts and native reposts; VM jobs for media
posts on the desktop CDP harness), pacing/counter state, and a safety
stop that must outrank every other rule.

## Design

- Tables: `cougars_content_queue` (one row per content item),
  `cougars_pipeline_state` (key/value: poster_mode, safety_stop,
  posts_today + Denver date, last_post_at, daily_target,
  min_spacing_minutes, pool counts), `cougars_vm_jobs` (work for the
  VM-side executor, US-CGR-005).
- The poster runs every 20 minutes and posts AT MOST one item per run.
  Counters and spacing live in `cougars_pipeline_state`; the workflow
  reads them before any dispatch and the verifier (US-CGR-001b, the
  Result Verifier workflow) writes them after a verified result.
- Dispatch routes by kind: `text` and `feature_repost` insert a row
  into the existing `extension_jobs` table (US-EXT-011 task types
  `x_post_text` / `x_repost_post`, standing approval recorded,
  created_by `n8n:cougars-content-poster`, idempotency
  `cougars-pipeline:<YYYY-MM-DD>:<item_id>`). `episode_image` inserts
  a `media_post` row into `cougars_vm_jobs` for the VM worker, because
  a content script cannot attach local files (US-EXT-011).
- Media handling is media-typed, not image-hardcoded: queue rows and
  media_post payloads carry `media_type`. A future `video` item kind
  routes to the same VM media route and is gate-bound the same way,
  so Jesse's explicit-video track (ordered Dec 8, 2026, scoped as a
  separate build) can add the type without reworking the poster; the
  worker refuses video with VIDEO_ROUTE_NOT_ENABLED until that
  track's workflow exists.
- poster_mode is `live` or `shadow`. In shadow mode the workflow makes
  every decision and records the would-be dispatch (route + payload)
  on the item row, but inserts no job. Shadow is the safe state while
  the LLM drip cron still owns posting; live requires that cron stood
  down (parent/Jesse action, named in the build report).

## Acceptance criteria

- Given safety_stop is set in pipeline state, when the poster runs,
  then it dispatches nothing and ends, whatever else is queued.
- Given poster_mode is shadow, when the poster runs, then decisions
  are recorded on item rows and no extension or VM job is inserted.
- Given the next queued episode_image item has gate_status other than
  pass, when the poster runs, then the item is marked blocked_gate
  with the reason on the row, nothing is dispatched for it, and the
  workflow never overrides the gate (no code path sets gate_status).
- Given the next queued item has caption_status other than pass, when
  the poster runs, then the item is marked blocked_caption and nothing
  is dispatched.
- Given posts_today (Denver date) has reached daily_target, or the
  last post is younger than min_spacing_minutes, or the Denver time is
  outside 08:00–23:59, when the poster runs, then it waits and
  dispatches nothing — and it never bursts to catch up: one item per
  run maximum, spacing always enforced.
- Given a queued text item with both checks pass in live mode, when
  the poster runs, then exactly one extension_jobs row exists with the
  US-EXT-012 row shape, the standing approval block, and the item is
  marked dispatching with that job id.
- Given a queued episode_image item with both checks pass in live
  mode, then exactly one cougars_vm_jobs media_post row exists and
  the item is marked dispatching with that job id.
- Given an extension or VM job result of done for a dispatching item,
  when the Result Verifier runs, then the item is marked posted with
  its URL, posts_today increments once, last_post_at updates, and a
  record_post VM job is queued so the result lands in the Rule 29
  slot ledger and the pipeline log.
- Given a job result carrying CAPTCHA_BLOCKED, a lock, or
  SIGNIN_REQUIRED, when the verifier runs, then safety_stop is set
  with the reason, the item is marked failed, and the poster stops
  until a human clears the flag.

## Automated tests

`tests/poster-core.test.mjs` (node:test) pins the shared decision
module `src/poster-core.mjs` — the exact source the builder inlines
into the workflow Code nodes — against every criterion above, and
`tools/dry-run.mjs` proves the same decisions against fixture rows in
the live tables with dispatch stubbed (shadow mode).
