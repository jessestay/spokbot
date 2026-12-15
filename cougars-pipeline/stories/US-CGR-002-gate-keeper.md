# US-CGR-002: @cougars gate-keeper workflow (n8n) + queue sync

As the @cougars growth operation, I want every image that lands in the
content pool to be hashed, checked against the image registry by the
real gate checker, and routed — full PASS to the postable pool,
anything else to a tracked review queue — by automation, so that the
US-CG-03 gate holds without a human remembering to run the checker,
and no image ever becomes postable without a recorded review.

Difficulty: medium-high. The gate checker and the registry live on the
VM's filesystem; n8n runs on the Oracle server. The split follows the
house pattern: n8n owns the bookkeeping and the decisions that are
pure state; the VM worker (US-CGR-005) runs the checker binary against
the exact files, because a verdict computed anywhere else is not the
gate.

## Design

- An hourly n8n workflow (COUGARS — Gate Keeper) inserts a
  `queue_sync` job into `cougars_vm_jobs`. The VM worker executes it:
  scans the own-content queue folders (today forward, Denver) and the
  pool inbox, hashes each image, runs
  `check_cougars_image_gate.py` on the exact file, and upserts a
  `cougars_content_queue` row whose gate_status is copied from the
  checker's exit code (0 → pass; 1/2 → blocked with the checker's
  reason). Captions are checked mechanically at the same pass
  (US-CGR-001 caption profile) and recorded as caption_status.
- The worker also upserts `cougars_review_queue` rows: an image whose
  hash has no registry entry is `awaiting_review`; when the registry
  later carries an entry for that hash (a reviewer — human or the
  production job — viewed the image and recorded verdict + three
  checks in files/cougars-image-registry.yaml), the row becomes
  `recorded` with the verdict fields copied FROM the registry.
- The workflow side recomputes the postable pool count from the queue
  table and writes it to pipeline state for the refill trigger
  (US-CGR-003). The workflow also mirrors the review queue into
  hidden_files/cougars-review-queue.md via a `render_review_queue`
  VM job, so the human review step works from a plain file.

## Hard rules

- No component of this pipeline ever writes a verdict, a check result,
  or a reviewer name. Verdicts enter the registry only from an actual
  review (Jesse's glance, the review pass, the production job's
  recorded review). The automation copies and routes; it never judges.
- A registry FAIL is blocked forever for those bytes; a re-review is a
  new entry only when the bytes change (the registry's own rule).

## Acceptance criteria

- Given a new image file in a scanned folder with no registry entry,
  when queue_sync runs, then a queue row exists with gate_status
  blocked and the checker's no-entry reason, and a review queue row
  exists with status awaiting_review.
- Given an image whose registry entry is PASS with all three checks
  pass, when queue_sync runs, then its queue row has gate_status pass
  and it counts toward the postable pool.
- Given an image whose registry entry is FAIL (any check), when
  queue_sync runs, then gate_status is blocked with the failed checks
  named, and it never counts toward the pool.
- Given a registry entry recorded after an image was queued as
  awaiting_review, when the next queue_sync runs, then the review
  queue row flips to recorded with the registry's verdict fields and
  the queue row's gate_status follows the checker, not the row's
  previous state.
- Given the same files scanned twice, when queue_sync runs again,
  then no duplicate queue or review rows exist (upsert by hash /
  item id).
- Given the poster is deciding (US-CGR-001), when an item's
  gate_status is blocked, then the poster blocks it — the gate-keeper
  and the poster read the same table and the same status values.

## Automated tests

`tests/queue-scan.test.mjs` pins the row-building and classification
logic against fixture folders and a fixture registry (PASS / FAIL /
no-entry / PASS-on-paper-with-failed-check), using the real checker
script as the classifier.
