"""Worf steward service for the server (US-DS-19).

Same contract as the desktop steward, narrowed to the server: receipts
only (done / blocked / needs-you), policy before retrieval, metadata-only
append-only audit log. Binds localhost only. Actions: presence_check,
list_classes, watch_status. There are no owner-only classes on the
server; the service token gates every action.
"""

import hmac
import json
import os
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

from . import SERVICE_NAME, __version__


def build_registry(cfg):
    return {a["key"]: a["class"] for a in cfg.get("assets", [])}


def decide(registry, action, key, token_ok):
    """Pure policy decision — the same shape as the desktop skeleton."""
    if not token_ok:
        return {"status": "blocked", "reason": "unauthenticated"}
    if action == "presence_check":
        if key not in registry:
            return {"status": "blocked", "reason": "unregistered_key"}
        return {"status": "done", "present": True, "key": key,
                "class": registry[key]}
    if action == "list_classes":
        classes = {}
        for k, cls in sorted(registry.items()):
            classes.setdefault(cls, []).append(k)
        return {"status": "done", "classes": classes}
    return {"status": "blocked", "reason": "unknown_action"}


def _now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def append_audit(state_dir, entry):
    os.makedirs(state_dir, exist_ok=True)
    path = os.path.join(state_dir, "audit.log")
    with open(path, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry, sort_keys=True) + "\n")


def watch_status(state_dir):
    path = os.path.join(state_dir, "last-run.json")
    if not os.path.isfile(path):
        return {"status": "needs-you", "reason": "no_runs_yet",
                "last_run": None}
    with open(path, "r", encoding="utf-8") as fh:
        run = json.load(fh)
    return {"status": "done", "last_run": {
        "run_id": run.get("run_id"),
        "generated_at": run.get("generated_at"),
        "findings_total": run.get("findings_total"),
        "by_severity": run.get("by_severity"),
        "deliveries": [{"target": d.get("target"),
                        "delivered": d.get("delivered")}
                       for d in run.get("deliveries", [])],
    }}


def make_handler(cfg, token):
    registry = build_registry(cfg)
    state_dir = cfg["state_dir"]

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # keep stdout clean
            pass

        def _send(self, code, payload):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._send(200, {"status": "ok", "service": SERVICE_NAME,
                                 "version": __version__})
            else:
                self._send(404, {"status": "blocked",
                                 "reason": "unknown_route"})

        def do_POST(self):
            if self.path != "/request":
                self._send(404, {"status": "blocked",
                                 "reason": "unknown_route"})
                return
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            try:
                body = json.loads(raw.decode("utf-8"))
            except ValueError:
                self._send(400, {"status": "blocked",
                                 "reason": "malformed_request"})
                return
            supplied = self.headers.get("X-Worf-Token") or ""
            token_ok = bool(token) and hmac.compare_digest(supplied, token)
            role = self.headers.get("X-Worf-Role") or "crew"
            action = body.get("action")
            key = body.get("key")
            if action == "watch_status":
                if not token_ok:
                    result = {"status": "blocked",
                              "reason": "unauthenticated"}
                else:
                    result = watch_status(state_dir)
            else:
                result = decide(registry, action, key, token_ok)
            append_audit(state_dir, {
                "ts": _now(), "requester": role,
                "class": registry.get(key, "unknown"),
                "action": action,
                "decision": "allow" if result["status"] == "done"
                else "block",
                "reason": result.get("reason", ""),
                "result": result["status"],
            })
            self._send(200, result)

    return Handler


def serve(cfg):
    svc = cfg.get("service", {})
    bind = svc.get("bind", "127.0.0.1")
    port = int(svc.get("port", 23911))
    token_file = svc.get("token_file")
    token = ""
    if token_file:
        with open(token_file, "r", encoding="utf-8") as fh:
            token = fh.read().strip()
    server = HTTPServer((bind, port), make_handler(cfg, token))
    server.serve_forever()


def main(argv=None):
    import argparse
    from .config import load_config
    parser = argparse.ArgumentParser(prog="worfwatch.service")
    parser.add_argument("--config", required=True)
    args = parser.parse_args(argv)
    serve(load_config(args.config))


if __name__ == "__main__":
    main()
