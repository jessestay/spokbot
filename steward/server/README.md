# Worf on the server — proactive security watch (Phase 5)

The desktop steward's sibling: Worf installed on the Oracle server (the
box that hosts staynalive.com), extended with a **proactive security
watch** — scheduled scans that find vulnerabilities and flaws on the
machine and in its code, detect attacks from its logs, and deliver a
structured findings report to a configured LLM target for fixing.
Stories: `../stories/server-watch-stories-2026-12-03.md` (US-DS-19…24).

**Worf detects and reports; it never remediates.** There is no code path
in this component that upgrades, edits, deletes, or blocks anything.
Findings are metadata only — a file, a line, a rule, a keyword class, a
count, an IP. A hardcoded-secret finding never carries the literal; the
planted-secret purity test in the suite proves the serialized report
stays clean.

## What the watch checks (every 6 hours, systemd timer, user `ubuntu`)

| Check | Story | What it does |
|---|---|---|
| `ports` | US-DS-20 | Inventories every listening socket; any public listener outside the configured expected set is a finding. |
| `packages` | US-DS-20 | Counts pending updates from security pockets (names + count). |
| `file_perms` | US-DS-20 | World-readable sensitive files (wp-config, env files) are findings; world-writable is high severity. Paths/contents are never read into evidence — path + mode only. |
| `http_exposure` | US-DS-20 | Requests the attacker probe set (`.env`, `.git`, credentials files, `k8s.yaml`, `wp-config` variants, `id_rsa`, `phpinfo`, …) against each configured site; any HTTP 200 is a high-severity finding (status code only recorded). |
| `code_scan` | US-DS-21 | Line-based static checks over the configured code roots (WordPress custom code incl. the SNA Site Chat plugin, and Worf's own code): hardcoded secret literals (keyword class only), debug modes left on, superglobals inside query lines, `eval(`, world-writable code files. |
| `log_watch` | US-DS-22 | Caddy journal probe bursts per real client IP (`Cf-Connecting-Ip` behind Cloudflare) and SSH failed-password counts per IP, against configured thresholds (defaults 50 probes / 20 failures per 6h window). |

An unreadable input makes that check `error` in the run record — never a
silent pass. A clean run still writes a "no findings" report and a run
record (US-DS-24).

## Reporting to an LLM (US-DS-23)

Every run writes the report (JSON + Markdown) to `state/findings/` on
the box first — that copy is the record of truth — then delivers to each
configured target:

- `webhook` — HTTP POST of the JSON report (the live install posts to a
  local n8n webhook, `worf-findings`, whose workflow files each report
  into a Data Table the crew reads — the same pattern as the VM bridge).
- `file` — a copy dropped in a configured directory.

Targets are **config, not code**: each target has a name (default
`Muse`) and pointing the watch at another LLM (e.g. Spokbot's own
endpoint) is a config change of name + URL. Delivery failures are
recorded in the run record; the run still completes.

## The steward service (US-DS-19)

A small HTTP service on `127.0.0.1:23911` (same port as the desktop),
systemd unit `worf.service`, `User=ubuntu`:

- `GET /health` → status + version metadata.
- `POST /request` with header `X-Worf-Token` (token file created at
  install, mode 600, never printed) and JSON `{action, key}`:
  `presence_check` (watched-asset registry), `list_classes`
  (`machine` / `code` / `attacks` with asset key names), `watch_status`
  (last run's counts + delivery status). Receipts only; every request is
  appended to `state/audit.log` with the desktop steward's metadata
  field set.

## Layout

| Path | What |
|---|---|
| `src/worfwatch/` | The watch package: `config` (fail-closed loading), `findings` (model + report builder), `scan_machine`, `scan_code`, `watch_logs`, `report` (delivery), `service` (steward API), `cli` (one scan pass) |
| `tests/test_watch.py` | unittest suite written from the US-DS-19…24 acceptance criteria (41 tests, synthetic fixtures) |
| `config/watch.example.json` | Synthetic example config — the live config exists only on the server |
| `deploy/` | systemd units (`worf.service`, `worf-watch.service`, `worf-watch.timer`) + idempotent `install.sh` |

## Install (on the server, as `ubuntu`)

1. Copy `steward/server/` to the server (it deploys to `/home/ubuntu/worf`).
2. Create `/home/ubuntu/worf/config/watch.json` from the example with the
   real scope (sites, code roots, expected ports, thresholds, targets).
3. Run `deploy/install.sh` (places units with sudo, creates the service
   token once, enables the service + the 6-hour timer).
4. Run the suite on the server: `cd /home/ubuntu/worf && python3 -m unittest discover -s tests`.
5. First scan by hand: `sudo systemctl start worf-watch.service`, then
   read `state/last-run.json` and the report in `state/findings/`.

## Known limits (honest)

- Caddy on this box writes no per-request access log; the probe-burst
  watch reads Caddy's journal (reverse-proxy error entries, which carry
  the request URI and client IP). Probes the edge rejects outright may
  not appear there — the HTTP exposure check is the control that proves
  those paths stay closed.
- The code scan is a deterministic line-based checker for the common
  flaw classes, not a full SAST platform: it will miss obfuscated or
  multi-line constructions, by design.
