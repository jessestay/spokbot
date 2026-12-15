"""Report delivery to configurable targets (US-DS-23).

The report is ALWAYS written to the on-box findings store first — that
copy is the record of truth. Delivery to each configured target is then
attempted and recorded; a failure is data in the run record, never an
exception and never hidden. Targets are config, not code: pointing the
watch at another LLM (Spokbot, a different endpoint) is a config change
of target name + webhook URL.

There is deliberately no remediation path anywhere in this package:
nothing here upgrades, edits, deletes, or blocks anything.
"""

import json
import os
import shutil

from .findings import render_markdown


def _default_http_post(url, payload, headers):
    import urllib.request
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.status


def deliver(report, cfg, http_post=None):
    http_post = http_post or _default_http_post
    state_dir = cfg["state_dir"]
    store = os.path.join(state_dir, "findings")
    os.makedirs(store, exist_ok=True)
    json_path = os.path.join(store, report["report_id"] + ".json")
    md_path = os.path.join(store, report["report_id"] + ".md")
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2, sort_keys=True)
    with open(md_path, "w", encoding="utf-8") as fh:
        fh.write(render_markdown(report))

    results = []
    for target in cfg.get("targets", []):
        name = target.get("name", "unnamed")
        ttype = target.get("type")
        result = {"target": name, "type": ttype, "delivered": False}
        try:
            if ttype == "file":
                drop = target["path"]
                os.makedirs(drop, exist_ok=True)
                shutil.copyfile(
                    json_path, os.path.join(
                        drop, report["report_id"] + ".json"))
                shutil.copyfile(
                    md_path, os.path.join(
                        drop, report["report_id"] + ".md"))
                result["delivered"] = True
            elif ttype == "webhook":
                headers = {}
                header_file = target.get("auth_header_file")
                if header_file:
                    with open(header_file, "r", encoding="utf-8") as fh:
                        line = fh.read().strip()
                    if ":" in line:
                        k, v = line.split(":", 1)
                        headers[k.strip()] = v.strip()
                status = http_post(target["url"], report, headers)
                result["status"] = status
                result["delivered"] = 200 <= int(status) < 300
                if not result["delivered"]:
                    result["error"] = "http_status_%s" % status
            else:
                result["error"] = "unknown_target_type"
        except Exception as exc:  # delivery failure is recorded, not raised
            result["error"] = "%s: %s" % (exc.__class__.__name__, exc)
        results.append(result)
    return results
