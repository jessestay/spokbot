# US-CGR-004: @cougars daily follower read (n8n)

As the @cougars growth operation, I want the daily follower count read
and logged by n8n through the existing Browser Arm route, so the
growth record in hidden_files/cougars-follower-log.md gains its dated
row every day without an LLM session having to remember it, and
growth claims keep citing a log that is actually current.

Difficulty: low-medium. The read itself is one `x_profile_read`
extension job (US-EXT-011, read type, no approval). The care is in
idempotency (one row per Denver date, whichever actor gets there
first) and in never treating a failed read as a number.

## Design

- COUGARS — Follower Read runs daily (schedule trigger; a Code node
  gates on Denver time 07:00–09:59 so the row lands in the morning).
  If pipeline state already records today's read, it ends.
- It inserts an `x_profile_read` job for https://x.com/cougars into
  extension_jobs (created_by `n8n:cougars-follower-read`,
  idempotency `cougars-followers:<YYYY-MM-DD>`).
- The Result Verifier (US-CGR-001) watches for the result: on done it
  parses the follower/following counts from the result envelope,
  records them in pipeline state, and queues an `append_follower_log`
  VM job; the worker appends the dated row to the follower log in the
  log's existing format ONLY if no row for that date exists (the
  engagement sessions use the same file; first writer wins, nobody
  double-logs).
- On a blocked result (SIGNIN_REQUIRED) the read is recorded as
  missed with the reason — never as a count — and does not set the
  content poster's safety stop (a read block is not a posting stop;
  the engagement jobs surface sign-in blocks under their own rule).

## Acceptance criteria

- Given no follower row exists for today, when the workflow runs in
  its window, then exactly one x_profile_read job is created for
  today (a second run the same day creates none).
- Given a done result with counts in the envelope, when the verifier
  runs, then pipeline state records the counts and exactly one
  append_follower_log job is queued with those counts.
- Given the follower log already has today's row (written by an
  engagement session), when the worker runs append_follower_log, then
  the file is left unchanged.
- Given a blocked or failed read, when the verifier runs, then no
  log row and no count are recorded; the miss and its reason are
  recorded in pipeline state.

## Automated tests

`tests/poster-core.test.mjs` pins the result-parsing and
already-read decisions; `tests/vm-worker.test.mjs` pins the
append-only-if-absent log behavior against a fixture log file.
