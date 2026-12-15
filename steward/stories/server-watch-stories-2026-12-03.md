# Server Watch stories — Worf on the Oracle server (proactive security watch)

Jesse's direction (Dec 3, 2026): install Worf on the Oracle server (the box
that hosts staynalive.com) and extend Worf's codebase with new proactive
security capabilities — continuously find vulnerabilities and flaws on the
machine and in its code, detect attacks, and send findings back to Muse
(or another configured LLM, e.g. Spokbot) to fix.

Design agreements (Dec 3, 2026), extending the desktop steward's doctrine
(see `data-steward-stories-2026-12-01.md`, which governs unchanged):

- **Worf detects and reports; it never remediates.** No auto-fix, no package
  upgrades, no config edits, no blocking of IPs. The receiving LLM fixes
  under its own guardrails.
- **Metadata only, as always.** A finding names a file, a line, a rule, a
  class, a count, an IP — never a secret value. A hardcoded-secret finding
  records the file, the line, and the keyword class (`password`, `api_key`,
  …); the literal itself is never captured into a finding, a report, or a
  log. This purity is tested, not assumed (same guarantee as US-DS-03/17).
- **Deterministic scanners.** Fixed rules, fixed thresholds from config.
  No LLM decides what is a finding (US-DS-10 doctrine: models may advise,
  never decide).
- **Server services run as the `ubuntu` user, never root** (Dec 3 lesson:
  a root-run audit service poisoned a shared cache and took healthy tools
  down). The systemd units set `User=ubuntu`.
- **Fail closed on config.** A missing or malformed watch config means no
  scan runs and the run record says why — never a scan with guessed scope.
- **Every run leaves a record.** A clean run produces a "no findings"
  record, not silence. Reports are always written on the box first;
  delivery to the configured target is best-effort on top, and a delivery
  failure is recorded, never hidden.
- BDD/TDD per the Nov 20 hard rule: these stories and their acceptance
  criteria came first; the Python suite in `server/tests/` is written from
  them. Code home: `steward/server/` in this repo. Live deployment data
  (the real watch config, findings, run records) lives only on the server.

Data classes used on the server: `machine`, `code`, `attacks` — the assets
Worf watches. There are no owner-only classes on the server (no banking or
tax data lives there); the service token gates all actions.

---

## Phase 5 — Worf on the server

### US-DS-19 — Steward service on the Oracle server — 3 pts

As a crew agent, I want Worf running on the Oracle server as a systemd
service under the `ubuntu` user, answering health and presence calls on
localhost only, so that the machine that hosts the owner's sites has the
same steward contract as the desktop.

Acceptance criteria:
- Given the server install, When the systemd unit is inspected, Then the
  service runs as `User=ubuntu` (never root), is enabled, and restarts on
  failure.
- Given the service is running, When a health request arrives from
  localhost, Then it returns service status and version metadata only.
- Given a request arrives on any non-loopback interface, Then the service
  does not answer (it binds 127.0.0.1 only).
- Given a `presence_check` for a registered watched asset (a site, a code
  root, a log source) with a valid token, Then Worf returns `present:
  true/false` and nothing else; an unregistered key returns `blocked`
  with reason `unregistered_key`; a missing/invalid token returns
  `blocked` with reason `unauthenticated`.
- Given a `list_classes` call with a valid token, Then Worf returns the
  server data classes (`machine`, `code`, `attacks`) with their asset key
  names — names only, no values.
- Given a `watch_status` call with a valid token, Then Worf returns the
  last watch run's metadata: run time, finding counts by severity, and
  delivery status per target — no finding evidence beyond counts.
- Given any service request, When it completes, Then an audit entry with
  the same metadata field set as the desktop steward (timestamp, requester
  role, data class, action, decision, reason, result) is appended to the
  server audit log, and no token or value appears in it.

### US-DS-20 — Machine vulnerability scan — 8 pts

As the site owner, I want Worf to scan the server on a schedule for the
machine-level weaknesses attackers actually exploit, so that an exposed
file or a stale package is found by us before it is found by a scanner bot.

Acceptance criteria:
- Given the configured sites, When the HTTP exposure check runs, Then it
  requests the configured probe paths (the set attackers request: `.env`
  variants, `.git`, `.svn`, `.aws`, `.ssh`, credentials files, `k8s.yaml`,
  `nginx.conf`, docker-compose files, `wp-config` variants, `id_rsa`,
  `phpinfo`, `.htaccess`, `.npmrc`, `.DS_Store`) and raises a
  high-severity finding for any path that returns content (HTTP 200) —
  recording site, path, and status code only, never response content.
- Given a site that renders the same page for every path (a catch-all,
  e.g. the jesse.fyi link-in-bio render), When the exposure check runs,
  Then each probe response is compared against a control request to a
  nonexistent path on the same site, and a probe response identical to
  the control (same status and body size) is NOT a finding — only a
  response that differs from the control counts as exposure. (Added
  Dec 3, 2026, after the first live run flagged jesse.fyi's catch-all
  page for `/credentials.yaml` and `/info.php`.)
- Given the configured sensitive paths and env-file globs, When the file
  permission check runs, Then any world-readable sensitive file raises a
  finding naming the path and its mode (never its contents), and any
  world-writable one raises a high-severity finding.
- Given the package state, When the package check runs, Then it counts the
  pending updates whose origin is a security pocket and raises one finding
  naming the count and the package names (names and versions only).
- Given the listening sockets, When the port check runs, Then every
  non-loopback listener is recorded in the report inventory, and any
  listener not in the configured expected set raises a finding naming the
  port and bind address.
- Given any scanner input is unreadable (a log, a command, a path), When
  the scan runs, Then that check records an `error` result in the run
  record and the scan continues with the remaining checks — an unreadable
  check is never reported as a pass.

### US-DS-21 — Code flaw scan — 5 pts

As the site owner, I want Worf to statically scan the machine's own code —
the WordPress custom code (including the SNA Site Chat plugin) and Worf's
own code — for the common flaw classes, so that a hardcoded secret or an
injection-prone pattern is caught by a deterministic checker instead of by
an incident.

Acceptance criteria:
- Given a code file containing an assigned secret literal (a password,
  secret, api key, or token keyword assigned a quoted literal of 8+
  characters), When the code scan runs, Then it raises a finding naming
  the file, the line number, and the keyword class — and the literal
  appears nowhere in the finding, the report, or any log (automated purity
  test with a planted fixture secret).
- Given a WordPress config or code file with debug mode enabled
  (`WP_DEBUG` true, or `display_errors` on), When the code scan runs,
  Then it raises a finding naming the file and line.
- Given a PHP file where a superglobal (`$_GET`, `$_POST`, `$_REQUEST`,
  `$_COOKIE`) appears on a line that also performs or builds a database
  query, When the code scan runs, Then it raises an injection-prone
  finding naming the file and line.
- Given a PHP file using `eval(`, When the code scan runs, Then it raises
  a high-severity finding naming the file and line.
- Given a world-writable file inside a scanned code root, When the code
  scan runs, Then it raises a finding naming the path and mode.
- Given clean code (no rule matches), When the code scan runs, Then it
  produces no findings for that root — placeholder and example literals
  (e.g. containing `example`, `changeme`, or a variable reference) do not
  trip the secret rule.

### US-DS-22 — Attack detection from logs — 5 pts

As the site owner, I want Worf to watch the web and auth logs for attack
patterns — probe bursts like the Dec 2, 2026 burst (521 probes from one
IP) and SSH brute force — so that an attack in progress is a finding
within one scan window, not a discovery during an outage.

Acceptance criteria:
- Given the Caddy journal entries for the scan window, When one real
  client IP (the `Cf-Connecting-Ip` header value where present, else the
  remote IP) requests probe paths at or above the configured threshold
  (default 50 per window), Then the watch raises an attack finding naming
  the IP, the count, and the window — never request headers beyond the
  IP, and never request bodies.
- Given the auth log for the scan window, When one source IP accumulates
  failed password attempts at or above the configured threshold (default
  20 per window), Then the watch raises an attack finding naming the IP
  and the count.
- Given log traffic below both thresholds, When the watch runs, Then it
  raises no attack findings (normal traffic is not an attack).
- Given a log source is missing or unreadable, When the watch runs, Then
  that source records an `error` in the run record — a silent log is
  never treated as a quiet log.

### US-DS-23 — Findings report to a configurable LLM target — 5 pts

As the crew lead, I want each watch run to produce a structured findings
report and deliver it to a configurable target — Muse by default,
Spokbot or another LLM when configured — so that findings reach an agent
that can fix them, in a shape it can act on, without Worf fixing anything
itself.

Acceptance criteria:
- Given a completed watch run, When the report is built, Then it is a
  machine-readable JSON document (plus a short human-readable rendering)
  carrying: report id, generation time, host label, the run's check
  results, finding counts by severity, and for each finding its id,
  category, severity, title, story reference, and metadata-only evidence.
- Given any finding, When the report is inspected, Then it contains no
  secret value: the report builder never receives values (scanners emit
  metadata only), and the planted-secret purity test from US-DS-21 covers
  the full serialized report.
- Given the report config, When delivery runs, Then the report is always
  written to the on-box findings store first, and then delivered to each
  configured target: a `webhook` target receives the JSON by HTTP POST;
  a `file` target receives a copy in its drop directory. Each target is
  named in the config (default name `Muse`), and pointing the watch at
  another LLM is a config change (target name + webhook URL), never a
  code change.
- Given a target delivery fails (unreachable, non-2xx), When delivery
  runs, Then the failure is recorded in the run record with the target
  name and error class, the on-box report remains the record of truth,
  and the run still completes.
- Given Worf's code, When it is inspected, Then there is no remediation
  path: no code in the watch upgrades, edits, deletes, or blocks anything
  on the machine. Detection and reporting only.

### US-DS-24 — Scheduled watch with a clean-run record — 3 pts

As the site owner, I want the watch to run on a stated cadence without
anyone asking, and to prove it ran even when it finds nothing, so that
"no news" is evidence, not absence of evidence.

Acceptance criteria:
- Given the server install, When the timers are listed, Then a systemd
  timer runs the watch every 6 hours as the `ubuntu` user, enabled.
- Given a watch run that finds nothing, When it completes, Then a run
  record exists stating the run time, the checks performed, and zero
  findings — and a "no findings" report is still delivered to the
  configured targets.
- Given a watch run, When it completes, Then exactly one run record is
  appended to the on-box run log (append-only, metadata only), whatever
  the outcome — including a config failure, which records `blocked` with
  the reason.
