# US-CGR-005: @cougars VM jobs — the pipeline's hands on this machine

As the @cougars growth operation, I want the steps that must touch
this VM's filesystem or Jesse's desktop — running the gate checker on
exact files, posting media through the desktop CDP harness, launching
desktop generation, appending to the markdown logs — to run as a
small claimed-job worker modeled on the Browser Arm protocol
(US-EXT-001/007/012), so n8n can orchestrate the whole pipeline while
every file and desktop action still happens where the files and the
desktop session actually are.

Difficulty: high. Four job types, one destructive-adjacent (posting),
all of it behind the same claim/result discipline as extension_jobs,
plus the desktop's known fragility (single-threaded agent, CDP
wedges) handled as recorded failures, never silent retries.

## Design

- Table `cougars_vm_jobs` mirrors `extension_jobs` columns and status
  flow (queued → claimed → done/failed), rows inserted with the
  US-EXT-012 wrapped-body contract when the public API is used.
- The worker (`src/vm-worker.mjs`) polls the table through the n8n
  public API over the SSH tunnel (the ext-job.mjs route), claims one
  job at a time, executes, and writes the result envelope back.
  Job types:
  - `queue_sync` — scan pool folders, run the gate checker and the
    caption checks, upsert queue + review rows (US-CGR-002).
  - `media_post` — copy the image to the desktop, drive the CDP
    harness poster (account switcher must read @cougars before
    anything is clicked; composer thumbnail verified before post;
    profile read-back verifies the post), return the post URL.
    The job payload and the queue row both carry `media_type`
    (`image` today; `video` reserved). A video item flows through
    this same job shape and is refused with the named error
    VIDEO_ROUTE_NOT_ENABLED until the video track's own workflow
    exists — Jesse ordered explicit-video testing as a separate
    track on Dec 8, 2026; no video workflow is built here.
  - `generation_batch` — build the FLUX jobs file from locked
    character descriptions + rotating scene templates and run the
    single standard generation route (US-CGR-003): ComfyUI
    FLUX.1-schnell GGUF via `gen_batch_comfy.py`, finished with
    `finish_photo.py`, outputs pulled into the pool inbox. No other
    generator exists in any code path.
  - `append_follower_log` — append today's row iff absent
    (US-CGR-004).
  - `record_post` — record a verified post in the Rule 29 slot
    ledger (slots.py) and append the pipeline log line.
  - `render_review_queue` — rewrite hidden_files/
    cougars-review-queue.md from the review table.
- A media_post whose page evidence shows a warning, lock, CAPTCHA, or
  the wrong active account fails with a SAFETY error code; the
  verifier turns that into the pipeline safety stop (US-CGR-001).
  The worker never retries a safety failure and never re-claims a
  failed job.
- The worker NEVER touches the X API (the DM reserve is not a posting
  route) and never writes registry verdicts.

## Acceptance criteria

- Given a queued job, when the worker polls, then exactly one worker
  claims it (status claimed with a timestamp) and a second poll does
  not hand it out again.
- Given a media_post job in dry-run mode, when the worker runs, then
  every step up to the dispatch click is prepared and validated
  (image staged, script generated, gate re-verified exit 0) and NO
  post is made; the result envelope says dry_run with the steps
  recorded.
- Given a media_post whose image fails the gate checker on
  re-verification at post time, when the worker runs, then the job
  fails GATE_BLOCKED and nothing is staged or posted — the gate is
  enforced at the last moment, not only at queue time.
- Given a queue_sync job, when the worker runs, then the result
  envelope carries the counts (scanned, pass, blocked, awaiting
  review) and the tables match the files on disk.
- Given the desktop is unreachable, when a desktop job runs, then it
  fails once with the transport reason recorded; the worker moves on
  to non-desktop jobs and never spins on the dead route.
- Given any job, when it finishes, then the row carries status,
  finished_at, and a result envelope — a job is never left claimed
  without an outcome (stale claims are reclaimed by the same 10-minute
  rule shape as extension-jobs-reclaim, applied by the worker's own
  sweep on startup).

## Automated tests

`tests/vm-worker.test.mjs` pins the claim discipline, the dry-run
media path, the gate re-verification, and the follower-log append
against fixture tables (an in-memory API stub) and fixture files.
