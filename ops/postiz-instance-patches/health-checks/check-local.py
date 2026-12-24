#!/usr/bin/env python3
"""Postiz LOCAL-route health check — sibling of check.py (relay route) and
check-direct.py (Public API route, retired by Jesse Dec 23, 2026).

Probes OUR OWN local integration
(~/workspace/custom-connectors/custom.postiz-local-ui/bin/client.py), which
talks only to Jesse's instance at publisher.staynalive.com through the same
backend routes the Postiz web UI uses. No Public API key, no MCP endpoint,
no Postiz cloud relay.

Two layers:
  1. Route map (no credential): public auth route 200, protected routes 401.
  2. Authenticated round-trip: integrations read + Bluesky draft
     create/read-back/delete. This layer is currently BLOCKED by a platform
     credential-policy wall (session-cookie/password schemes are declined by
     name in Muse's secure credential system) — reported as BLOCKED with
     the exact reason, never as PASS.

Exit 0 = all layers pass. Exit 1 = any probe failed OR the round-trip is
blocked. Run after any instance upgrade: the UI's internal routes are not a
versioned public contract, so an upgrade can move them (the instance is open
source and ours to patch — see the schema-compat shim).
"""
import datetime
import subprocess
import sys

CLIENT = "/home/hatch/workspace/custom-connectors/custom.postiz-local-ui/bin/client.py"
TIMEOUT = 120


def run(args):
    try:
        p = subprocess.run([sys.executable, CLIENT] + args,
                           capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return None, f"timed out after {TIMEOUT}s"
    return p, ""


def main():
    failures = []
    blocked = []

    p, err = run(["probe"])
    if p is None:
        print("FAIL probe — " + err)
        failures.append("probe")
    else:
        for line in p.stdout.strip().splitlines():
            print(line)
        if p.returncode != 0:
            failures.append("probe")

    date = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    p, err = run(["round-trip", "--date", date])
    if p is None:
        print("FAIL round-trip — " + err)
        failures.append("round-trip")
    elif p.returncode == 2:
        reason = (p.stderr.strip().replace("error: CREDENTIAL WALL: ", "")
                  or "credential wall")[:300]
        print("BLOCKED round-trip — " + reason)
        blocked.append("round-trip")
    elif p.returncode != 0:
        print("FAIL round-trip — " + (p.stderr.strip() or p.stdout.strip())[:300])
        failures.append("round-trip")
    else:
        for line in p.stdout.strip().splitlines():
            print("PASS " + line)

    if failures:
        print("RESULT: FAIL — broken probes: " + ", ".join(failures))
        return 1
    if blocked:
        print("RESULT: BLOCKED — route map live; authenticated round-trip "
              "blocked by the credential-policy wall (see client docstring). "
              "Bundled connector remains the working route.")
        return 1
    print("RESULT: PASS — local UI-session route healthy against "
          "publisher.staynalive.com (no API key, no relay)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
