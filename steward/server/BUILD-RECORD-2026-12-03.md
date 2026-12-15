# Build record — Worf Phase 5: server install + proactive security watch

Date: Dec 3, 2026. Order: Jesse (main chat) — install Worf on the Oracle
server and extend it with proactive security capabilities that report
findings to Muse (or another configured LLM) for fixing.
Stories: `../stories/server-watch-stories-2026-12-03.md` (US-DS-19…24).

## What was built (canonical source: `steward/server/` in this repo)

- `src/worfwatch/` — Python package (stdlib only): fail-closed config,
  finding/report model, machine scanners (ports, packages, file perms,
  HTTP exposure with catch-all control comparison), code flaw scanner,
  log attack watch (Caddy journal probe bursts + SSH brute force),
  report delivery (webhook + file targets, config-named), steward
  service (localhost API: health, presence_check, list_classes,
  watch_status), and the one-pass watch runner.
- `tests/test_watch.py` — unittest suite written from the acceptance
  criteria BEFORE implementation: 41 tests green at first implementation;
  two live-run defects were caught by new tests written red-first
  (loopback 127/8 + zone suffix; the real HTTP opener against a local
  server), and a third (catch-all false exposure) by a story amendment +
  two more tests. Final suite: **45/45 green**, locally and on the server.
  The desktop PowerShell suite (77 tests) is untouched.
- `deploy/` — systemd units + idempotent installer. `config/` — synthetic
  example config (the live config exists only on the server).

## Install on macf-server (129.146.109.49)

- Deployed to `/home/ubuntu/worf` (src, tests, config, state). Service
  token created once at install, mode 600, never printed.
- `worf.service` — running, enabled, **User=ubuntu**, binds
  127.0.0.1:23911. Verified live: /health, presence_check (done),
  unregistered key (blocked/unregistered_key), missing token
  (blocked/unauthenticated), list_classes, watch_status; audit log
  appends metadata-only entries.
- `worf-watch.timer` — enabled, every 6 hours (00/06/12/18 UTC +
  randomized delay ≤10 min), runs `worf-watch.service` (oneshot,
  User=ubuntu).
- Reporting path: each run writes JSON + Markdown to
  `/home/ubuntu/worf/state/findings/` (record of truth), then POSTs the
  JSON to the local n8n webhook `worf-findings` (target name `Muse`).
  New n8n workflow `worf-findings-intake` (id BNqy6rWp2gQQFQbT, active)
  files each report into the new Data Table `worf_findings`
  (id b0rsj5XpEgFi5lzd) — the same Data Table pattern as the browser
  extension. A second target archives a copy to
  `/home/ubuntu/worf/delivered/`. Repointing to Spokbot = config change
  (target name + webhook URL), no code change.
  Note: one synthetic row (`TEST2`, 0 findings) from intake verification
  remains in the table — this n8n version's public API refuses row
  deletes (405); it is clearly labeled and harmless.

## First live runs (Dec 3, 2026, three runs; the third is the record)

Checks all `ok`. Findings (5, all medium, all real):

1. **21 pending security updates** (openssl, libssl3t64, rsyslog,
   util-linux set, …) — matches an independent `apt` count exactly.
2. **`/var/www/staynalive/wp-config.php` is world-readable (0644)**.
3. **Three `.env` files under /home/ubuntu are group/world-readable
   (0664)**: `macf-baseline/.env`, `macf-live-snapshot/.env`,
   `macf-staging/.env`. (Paths + modes only — contents never read into
   any finding.)

Correct negatives, verified against ground truth: public listeners
match the expected set exactly (22, 80, 443, 111, 4000, 5678, 28243 —
all inventoried in the report); HTTP exposure = 0 (staynalive.com probe
paths are refused by the edge fix that landed at 16:02 UTC, before the
first scan; jesse.fyi is a verified catch-all render — it returns the
identical 63,818-byte page for every path, which is why the control
comparison exists); code scan = 0 across 5 roots (the `sna-*` WordPress
plugins + Worf's own source); log watch = 0 (no probe burst or SSH
brute force at/above threshold in the 6h window — the Dec 2 burst is
outside the window).

Run history: run 1 (7 findings) contained the two defects above (DNS
stub false positives + exposure check errored); run 2 (7) fixed ports
but flagged the jesse.fyi catch-all; run 3 (5) is the correct record.
All three reports are filed in the `worf_findings` table and on the box.

## Honest limits

- Caddy writes no per-request access log on this box; probe detection
  reads Caddy's journal error entries (which carry URI + client IP).
  Edge-rejected probes may not appear there; the exposure check is the
  control that proves those paths stay closed.
- The code scanner is a deterministic line-based checker for common
  flaw classes, not a full SAST platform.
- Worf never remediates: the 21 updates and the file modes above are
  findings for the receiving LLM/owner to act on, not actions taken.
- Side observation: the copy of `N8N_MCP_API_KEY` in the server's
  slack-agents `.env` appears stale (the workflows API returned empty
  with it; the current key from the VM worked). Not changed — flagged
  for the parent.
