# @cougars n8n content pipeline

Built Dec 8, 2026 on Jesse's order (22:41 MST): "Make sure as much of
this is automated through N8N as possible, including all gates and
improvements." Stories US-CGR-001..005 in `stories/`, decision logic
in `src/poster-core.mjs` (inlined verbatim into the workflow Code
nodes — the workflows run the tested code), tests in `tests/`
(40 passing), the VM worker in `src/vm-worker.mjs`, the idempotent
builder in `n8n/build-cougars-n8n.mjs`.

## Step map — what moved where, and why

| Step | Where | Why |
|---|---|---|
| Queue building from dated episode folders + extension text file | n8n (Gate Keeper → `queue_sync` VM job) | Mechanical scan + hash + checker runs |
| Image gate verdict on queue rows | The real checker binary (`check_cougars_image_gate.py`), invoked by the worker | The gate is code already; the pipeline only copies its verdict |
| Caption mechanical checks | `check_content.py --type social --strict`, classified by the tested caption profile in poster-core (emoji-only non-ASCII passes with a note; everything else blocks) | Mechanical |
| Post / don't-post decision, pacing, counters, spacing, daily target 9 | n8n Content Poster + Result Verifier, logic = `src/poster-core.mjs` | Pure state machine |
| Text posts + native reposts dispatch | Browser Arm `extension_jobs` (existing) | Existing proven route; extension cannot attach files |
| Media (image) posts dispatch | VM job `media_post` → worker → desktop Brave CDP harness | Only route that can attach local image files |
| Post verification | Profile read-back inside the media executor + verifier workflow applying job results | Read-back or it didn't happen |
| Slot ledger + pipeline log writes | VM job `record_post` | File work stays on the VM |
| Pool accounting (postable count) | Worker during `queue_sync` → pipeline state | Feeds the refill trigger |
| Refill decision (pool < 8, in-flight guard, 6h cooldown) | n8n Refill Trigger | Pure state |
| Generation execution | VM job `generation_batch` → worker → desktop FLUX route | Desktop GPU work |
| Follower count read | n8n Follower Read → `x_profile_read` extension job → verifier → `append_follower_log` VM job | Existing browser route; log append is file work |
| Review queue rendering | VM job `render_review_queue` → `hidden_files/cougars-review-queue.md` | The review step works from this file |
| **Image review judgment (anatomy / faces / realism)** | **Stays human/LLM, outside n8n** | Requires viewing the image; the pipeline queues and tracks it, never simulates it. Verdicts enter ONLY by being recorded in `files/cougars-image-registry.yaml`; the worker copies them from the registry at sync time |
| **Jesse's per-image overrule + glance test** | **Jesse only** | His standing rule; recorded in the registry, never rewritten by the pipeline |
| Episode story / caption writing, scene selection, creator study for reposts | LLM layer (unchanged) | Judgment work |
| X safety stops (CAPTCHA / lock / sign-in / wrong account) | Poster halts: verifier sets `safety_stop` in state on any safety error code | Standing rule; surfacing is the parent agent's digest job |

## Generation route — FLUX only (Jesse, Dec 8, 2026, 22:54)

The local FLUX route is the single standard for ALL @cougars images:
desktop ComfyUI serving **FLUX.1-schnell GGUF Q4**, driven by
`gen_batch_comfy.py` (768x768, 4 steps, locked cast seeds), finished
with `finish_photo.py` (downscale to 384, grain 0.03). The worker's
`GENERATION_ROUTE` constant pins it; there is no alternate generator
in any code path — if ComfyUI is down the job fails
`COMFY_UNAVAILABLE`, it never falls back to SD1.5/SDXL or cloud.

## Video readiness (no video workflow built)

Jesse ordered explicit-video testing as a separate track (Dec 8,
2026). Nothing video is built here, but the poster is media-typed:
queue rows and `media_post` payloads carry `media_type`
(`image` today, `video` reserved), `mediaTypeFor` in poster-core
routes a future `video` kind to the same VM media route with the
same gate binding, and the worker's media executor refuses video
with the named error `VIDEO_ROUTE_NOT_ENABLED` until that track's
workflow exists. Adding the type later needs no poster rework.

## Workflows (all active, America/Denver)

| Workflow | Id | Schedule |
|---|---|---|
| COUGARS — Content Poster | tlmYPpIwzWmoevkh | every 20 min |
| COUGARS — Result Verifier | tUK1PUDcyE6pPZHJ | every 5 min |
| COUGARS — Gate Keeper | RzSBX6qCqGlKGE2T | hourly |
| COUGARS — Refill Trigger | cyxUx8P48SX3xRxg | hourly |
| COUGARS — Follower Read | uAs4YcrvifcdKMNe | every 30 min (Denver 07:00–09:59 gate inside) |

Tables: `cougars_content_queue` ckIoxWZx4DtkAVbE,
`cougars_pipeline_state` Q7RZIBQDIHvuKqNp,
`cougars_review_queue` AUbFMJKYhNgc2aae,
`cougars_vm_jobs` 5AGZ2IocQpcJJ9ua (ids also in
`n8n/cougars-tables.json`).

## Safety seeds — read before flipping anything

Pipeline state is seeded deliberately:

- `poster_mode = shadow` — the poster decides and records the
  would-be dispatch on each item but inserts NO jobs. The LLM drip
  cron still owns posting. **To go live:** stand the drip cron down,
  set `poster_mode = live`, and reset any `shadow_dispatch` queue
  rows back to `queued` (one pass over `cougars_content_queue`), so
  the poster re-evaluates them for real.
- `refill_enabled = false` — the refill trigger evaluates hourly but
  inserts no generation jobs (avoids colliding with desktop work
  already in flight). Flip to `true` to arm desktop FLUX generation.
- `next_text_day = 29` — the text queue files Days 29+ (Day 28
  completed Dec 8; the extension file holds Days 23–35 verbatim).
- Daily flow target 9, minimum spacing 45 minutes, posting window
  from 08:00 Denver — inside `decidePoster`, no catch-up bursts.

## Verification (Dec 8, 2026)

- Tests: `node --test tests/*.test.mjs` → 40/40 pass.
- Row-update contract live-verified on a probe row (the assumed
  PATCH /rows shape is 405 on this n8n; the client in
  `src/n8n-api.mjs` uses the verified PATCH /rows/update + filter
  form, and DELETE /rows/delete with a query filter).
- Dry run: `node tools/dry-run.mjs` → 12/12 checks. (a) ep2-a
  (registry FAIL, realism) blocked and logged `blocked_gate`, no job
  inserted; (b) a registry-PASS image reached `shadow_dispatch` with
  the would-be media_post payload recorded, no job inserted;
  (c) a stubbed done result moved only `posts_today_fixture`, never
  the real counter, no ledger followup. Fixtures cleaned up, state
  restored.
- Live `queue_sync` (worker, watch mode): 12 episode images scanned,
  6 gate pass / 6 blocked (matches the registry), ep6-a and ep6-b
  pass and `queued` for Dec 9, ep7-b `queued` for Dec 10, past
  folders `inventory` only, 7 text rows filed from Day 29,
  `postable_pool_count = 6` matching a hand count.

## Honest residuals

- The media_post executor is written from the proven cdp.mjs /
  coug_post patterns but has NOT posted live yet — the first live
  media post (after the shadow → live flip) should be watched.
- The generation executor depends on parsing the desktop's
  `characters.md`; if it cannot be read or parsed the job fails
  named (CHARACTERS_UNREADABLE / CHARACTERS_PARSE) rather than
  inventing character descriptions.
- The worker runs as a plain nohup process on this VM
  (`node src/vm-worker.mjs --watch`, log `worker.log`); it does not
  auto-restart on VM replacement. Re-run the builder + restart the
  worker after any VM churn.
