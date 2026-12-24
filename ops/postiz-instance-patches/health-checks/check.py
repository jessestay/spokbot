#!/usr/bin/env python3
"""Postiz connector health check — catches the Dec 22, 2026 breakage class:
the Muse Postiz connector (postiz-connector-cli) failing against Jesse's
SELF-HOSTED instance (publisher.staynalive.com) because the Postiz cloud
relay validates the instance's tool answers against the cloud's current
output schemas, and the instance's answers drifted from them.

Read-only probes (no publishing, no posting):
  status, groupList, integrationList, postsListTool (wide window),
  mediaListTool, integrationSchema (bluesky).
With --with-upload it also probes uploadFromUrlTool with a small public
image (writes one item into the Postiz media library; not a post).

Exit 0 = all probes pass. Exit 1 = one or more probes failed (names printed).
Each probe line: PASS/FAIL <tool> <one-line detail>.
"""
import json, subprocess, sys

CLI = "/opt/hatch/bin/postiz-connector-cli"
TIMEOUT = 240

def run(tool, args):
    try:
        p = subprocess.run([CLI, tool, "--arguments-json", json.dumps(args)],
                           capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return False, f"timed out after {TIMEOUT}s"
    out = p.stdout.strip()
    try:
        d = json.loads(out)
    except Exception:
        return False, f"unparseable output: {out[:160]}"
    if d.get("isError"):
        try:
            msg = json.loads(d["content"][0]["text"]).get("message", "")
        except Exception:
            msg = str(d.get("content"))[:160]
        return False, msg[:200]
    return True, d

def main():
    with_upload = "--with-upload" in sys.argv
    failures = []

    ok, r = run("status", {})
    # status is a connection command; its shape differs (no --arguments-json use)
    p = subprocess.run([CLI, "status"], capture_output=True, text=True, timeout=60)
    try:
        connected = json.loads(p.stdout).get("status") == "connected"
    except Exception:
        connected = False
    print(("PASS " if connected else "FAIL ") + "status " + ("" if connected else p.stdout[:120]))
    if not connected: failures.append("status")

    ok, r = run("groupList", {})
    print(("PASS " if ok else "FAIL ") + "groupList" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("groupList")

    ok, r = run("integrationList", {})
    detail = ""
    if ok:
        try:
            payload = json.loads(r["content"][0]["text"]) if r.get("content") else r.get("structuredContent", {})
            n = len(payload.get("output", []))
            detail = f" — {n} integrations"
            if n == 0: ok = False; detail += " (empty: FAIL)"
        except Exception as e:
            ok = False; detail = f" — parse error {e}"
    print(("PASS " if ok else "FAIL ") + "integrationList" + (detail if ok else " — " + str(r)))
    if not ok: failures.append("integrationList")

    ok, r = run("postsListTool", {"startDate": "2026-01-01T00:00:00", "endDate": "2027-12-31T23:59:59"})
    print(("PASS " if ok else "FAIL ") + "postsListTool" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("postsListTool")

    ok, r = run("mediaListTool", {"page": 1})
    print(("PASS " if ok else "FAIL ") + "mediaListTool" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("mediaListTool")

    ok, r = run("integrationSchema", {"isPremium": False, "platform": "bluesky"})
    print(("PASS " if ok else "FAIL ") + "integrationSchema" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("integrationSchema")

    if with_upload:
        ok, r = run("uploadFromUrlTool", {"url": "https://publisher.staynalive.com/favicon.ico"})
        print(("PASS " if ok else "FAIL ") + "uploadFromUrlTool" + ("" if ok else " — " + str(r)))
        if not ok: failures.append("uploadFromUrlTool")

    if failures:
        print("RESULT: FAIL — broken probes: " + ", ".join(failures))
        return 1
    print("RESULT: PASS — connector healthy against publisher.staynalive.com")
    return 0

if __name__ == "__main__":
    sys.exit(main())
