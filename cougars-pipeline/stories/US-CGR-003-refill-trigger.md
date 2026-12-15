# US-CGR-003: @cougars postable-pool refill trigger (n8n)

As the @cougars growth operation, I want the postable image pool
watched by n8n and the desktop FLUX generation batch kicked off
automatically when the pool runs low, so the content ramp Jesse
ordered on Dec 8, 2026 never stalls waiting for someone to notice the
cupboard is bare — while the review of every generated image stays a
human/LLM judgment outside the automation.

Difficulty: medium. The trigger itself is pure state (pool count vs
threshold, in-flight guard, cooldown). The generation kickoff crosses
to the VM worker (US-CGR-005), which drives the desktop's local FLUX
route.

THE ROUTE (Jesse, Dec 8, 2026, 22:54 — standing direction): the
local FLUX route is the single standard generation route for ALL
@cougars images: desktop ComfyUI serving FLUX.1-schnell GGUF Q4,
driven by `gen_batch_comfy.py` (768x768, 4 steps, locked cast seeds,
the US-CG-03 generation-time style block), finished with
`finish_photo.py` (downscale to 384, grain 0.03). No alternate
generator — no SD1.5/SDXL `gen_batch*.py`, no cloud route — may be
called from any workflow path. If the FLUX route is down, the job
fails with the reason recorded; it never falls back.

## Design

- COUGARS — Refill Trigger (hourly) reads `postable_pool_count` from
  pipeline state (maintained by the gate-keeper, US-CGR-002) and the
  recent `generation_batch` VM jobs.
- Threshold: pool < 8 → trigger. Guards: no generation job queued or
  running, and none completed in the last 6 hours (cooldown), so a
  slow review queue cannot cause runaway generation.
- The trigger inserts one `generation_batch` VM job. The worker builds
  a jobs file from the locked character descriptions and a rotating
  set of pre-written standalone scene templates (mechanical rotation,
  no story writing — episode story production stays with the nightly
  production job), ensures the desktop ComfyUI server answers on
  port 8188 (starting it detached if needed), launches
  `gen_batch_comfy.py` detached, polls the out folder, runs the
  finish pass, and lands the finished outputs in the pool inbox
  (hidden_files/cougars-image-pool-inbox/<YYYY-MM-DD>/), where the
  next queue_sync hashes, gate-checks, and review-queues them.
- Generated images are NEVER auto-registered and NEVER postable on
  arrival: they enter as awaiting_review like any other new bytes.

## Acceptance criteria

- Given postable_pool_count is 8 or more, when the trigger runs, then
  no generation job is created.
- Given the pool is below 8 and a generation job is already queued or
  running, or one finished under 6 hours ago, when the trigger runs,
  then no second job is created.
- Given the pool is below 8 and no guard applies, when the trigger
  runs, then exactly one generation_batch VM job exists with the
  batch size and template rotation recorded in its payload.
- Given the desktop or the FLUX route is down, when the worker
  runs the job, then the job fails with the reason recorded (never a
  silent success, and never a fallback to another generator), and
  the trigger's cooldown still applies so the failure is surfaced
  once, not retried hourly all night.
- Given a completed batch, when queue_sync next runs, then every
  output has a review queue row awaiting_review and none has a
  gate_status of pass.

## Automated tests

`tests/poster-core.test.mjs` pins the trigger decision function
(threshold, in-flight guard, cooldown) against fixture state;
`tests/queue-scan.test.mjs` covers the inbox landing classification.
