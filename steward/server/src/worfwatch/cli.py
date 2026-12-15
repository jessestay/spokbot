"""Watch runner (US-DS-20..US-DS-24): one scan pass over the machine,
its code, and its logs; builds the findings report; delivers it to the
configured targets; appends exactly one run record. Detection and
reporting only — nothing in this runner changes the machine.
"""

import glob
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

from . import report as wreport
from . import scan_code, scan_machine, watch_logs
from .config import ConfigError, load_config
from .findings import build_report


def _now():
    return datetime.now(timezone.utc)


def _run_command(argv, timeout=120):
    proc = subprocess.run(argv, capture_output=True, text=True,
                          timeout=timeout)
    return proc.stdout


def run_watch(cfg, runner=None):
    runner = runner or _run_command
    now = _now()
    run_id = "run-" + now.strftime("%Y%m%dT%H%M%SZ")
    generated_at = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    findings = []
    checks = []

    def record(name, result, count, **extra):
        entry = {"name": name, "result": result, "findings": count}
        entry.update(extra)
        checks.append(entry)

    # --- ports ------------------------------------------------------
    try:
        out = runner(["ss", "-tln"])
        listeners = scan_machine.parse_ss_listeners(out)
        inventory, found = scan_machine.check_ports(
            listeners, cfg.get("expected_public_ports", []))
        findings.extend(found)
        record("ports", "ok", len(found), inventory=inventory)
    except Exception as exc:
        record("ports", "error", 0, error=exc.__class__.__name__)

    # --- packages ---------------------------------------------------
    try:
        out = runner(["apt", "list", "--upgradable"])
        pkgs = scan_machine.parse_apt_upgradable(out)
        found = scan_machine.check_packages(pkgs)
        findings.extend(found)
        record("packages", "ok", len(found),
               upgradable_total=len(pkgs))
    except Exception as exc:
        record("packages", "error", 0, error=exc.__class__.__name__)

    # --- sensitive file permissions ---------------------------------
    try:
        paths = scan_machine.expand_sensitive_paths(
            cfg.get("sensitive_paths", []), cfg.get("env_globs", []))
        found = scan_machine.check_file_perms(paths)
        findings.extend(found)
        record("file_perms", "ok", len(found), checked=len(paths))
    except Exception as exc:
        record("file_perms", "error", 0, error=exc.__class__.__name__)

    # --- HTTP exposure ----------------------------------------------
    exposure_errors = 0
    exposure_found = 0
    probe_paths = cfg.get("probe_paths") or \
        scan_machine.DEFAULT_PROBE_PATHS
    for site in cfg.get("sites", []):
        try:
            found = scan_machine.check_http_exposure(
                site["base_url"], probe_paths)
            findings.extend(found)
            exposure_found += len(found)
        except Exception:
            exposure_errors += 1
    record("http_exposure", "error" if exposure_errors else "ok",
           exposure_found, sites=len(cfg.get("sites", [])),
           errors=exposure_errors)

    # --- code scan ----------------------------------------------------
    code_found = 0
    code_errors = []
    roots = []
    for root in cfg.get("code_roots", []):
        roots.extend(sorted(glob.glob(root)) or [root])
    for root in roots:
        found, errors = scan_code.scan_root(root)
        findings.extend(found)
        code_found += len(found)
        code_errors.extend(errors)
    record("code_scan", "error" if code_errors else "ok", code_found,
           roots=len(roots), errors=len(code_errors))

    # --- log watch ----------------------------------------------------
    logs_cfg = cfg.get("logs", {})
    window_hours = logs_cfg.get("window_hours", 6)
    thresholds = {"probe": cfg["thresholds"].get("probe_burst_per_ip", 50),
                  "ssh": cfg["thresholds"].get("ssh_failures_per_ip", 20)}
    log_errors = 0
    auth_counts = {}
    probe_counts = {}
    auth_path = logs_cfg.get("auth_log")
    if auth_path:
        try:
            with open(auth_path, "r", encoding="utf-8",
                      errors="replace") as fh:
                auth_counts = watch_logs.parse_auth_failures(fh)
        except OSError:
            log_errors += 1
    unit = logs_cfg.get("caddy_journal_unit")
    if unit:
        try:
            out = runner(["journalctl", "-u", unit, "-o", "cat",
                          "--no-pager", "--since",
                          "-%d hours" % window_hours], timeout=180)
            probe_counts = watch_logs.parse_caddy_probes(
                out.splitlines())
        except Exception:
            log_errors += 1
    found = watch_logs.check_attacks(auth_counts, probe_counts,
                                     thresholds)
    findings.extend(found)
    record("log_watch", "error" if log_errors else "ok", len(found),
           window_hours=window_hours, errors=log_errors)

    # --- report + delivery ---------------------------------------------
    for i, f in enumerate(findings, start=1):
        f.id = "F-%04d" % i
    report = build_report(cfg["host_label"], run_id, generated_at,
                          checks, findings)
    deliveries = wreport.deliver(report, cfg)
    run_record = {
        "run_id": run_id,
        "generated_at": generated_at,
        "host": cfg["host_label"],
        "status": "done",
        "findings_total": len(findings),
        "by_severity": report["summary"]["by_severity"],
        "checks": [{"name": c["name"], "result": c["result"],
                    "findings": c["findings"]} for c in checks],
        "deliveries": deliveries,
        "report_id": report["report_id"],
    }
    state_dir = cfg["state_dir"]
    os.makedirs(state_dir, exist_ok=True)
    with open(os.path.join(state_dir, "runs.jsonl"), "a",
              encoding="utf-8") as fh:
        fh.write(json.dumps(run_record, sort_keys=True) + "\n")
    with open(os.path.join(state_dir, "last-run.json"), "w",
              encoding="utf-8") as fh:
        json.dump(run_record, fh, indent=2, sort_keys=True)
    return run_record


def main(argv=None):
    import argparse
    parser = argparse.ArgumentParser(prog="worfwatch.cli")
    parser.add_argument("--config", required=True)
    args = parser.parse_args(argv)
    try:
        cfg = load_config(args.config)
    except ConfigError as exc:
        print("blocked: %s" % exc, file=sys.stderr)
        return 2
    record = run_watch(cfg)
    print(json.dumps({"run_id": record["run_id"],
                      "findings_total": record["findings_total"],
                      "by_severity": record["by_severity"]}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
