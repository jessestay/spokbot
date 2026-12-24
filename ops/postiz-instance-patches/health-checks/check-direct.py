#!/usr/bin/env python3
# DEPRECATED Dec 23, 2026: the Public API key route this checks was REJECTED
# by Jesse ("doesnt need their api"). No key was ever entered; this check
# cannot pass and is kept as a record only. See
# ~/workspace/custom-connectors/custom.postiz-local/RETIRED.md and the local
# UI-session route in ~/workspace/custom-connectors/custom.postiz-local-ui/.
"""Postiz DIRECT-route health check — same probe set as check.py, but through
the local custom connector (custom.postiz-local), which talks straight to the
instance's own MCP endpoint at https://publisher.staynalive.com/api/mcp with
the instance's own API key. No Postiz cloud relay in the path, so this check
cannot fail from cloud schema drift — the Dec 22, 2026 breakage class.

Read-only probes: list-tools (status equivalent), groupList, integrationList,
postsListTool (wide window), mediaListTool, integrationSchema (bluesky).
With --with-upload it also probes uploadFromUrlTool with a small public image
(writes one item into the Postiz media library; not a post).

Exit 0 = all probes pass. Exit 1 = one or more probes failed (names printed).
Each probe line: PASS/FAIL <tool> <one-line detail>.
"""
import json, subprocess, sys, tempfile, os

CLIENT = "/home/hatch/workspace/custom-connectors/custom.postiz-local/bin/client.py"
TIMEOUT = 120

def call_tool(name, args):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(args, f)
        path = f.name
    try:
        p = subprocess.run([sys.executable, CLIENT, "call-tool", "--name", name,
                            "--arguments-file", path],
                           capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return False, f"timed out after {TIMEOUT}s"
    finally:
        os.unlink(path)
    if p.returncode != 0:
        return False, (p.stderr.strip() or p.stdout.strip())[:200]
    try:
        d = json.loads(p.stdout)
    except Exception:
        return False, f"unparseable output: {p.stdout[:160]}"
    if d.get("isError"):
        try:
            msg = json.loads(d["content"][0]["text"]).get("message", "")
        except Exception:
            msg = str(d.get("content"))[:160]
        return False, msg[:200]
    return True, d

def payload_of(d):
    try:
        return json.loads(d["content"][0]["text"])
    except Exception:
        return d.get("structuredContent", {})

def main():
    with_upload = "--with-upload" in sys.argv
    failures = []

    # status equivalent: the direct client has no relay "status" command;
    # a successful initialize + tools/list IS the connection proof.
    try:
        p = subprocess.run([sys.executable, CLIENT, "list-tools"],
                           capture_output=True, text=True, timeout=TIMEOUT)
        tools = json.loads(p.stdout).get("tools", []) if p.returncode == 0 else []
        connected = len(tools) > 0
        detail = f" — {len(tools)} tools" if connected else (p.stderr.strip()[:160] or "no tools")
    except Exception as e:
        connected, detail = False, str(e)[:160]
    print(("PASS " if connected else "FAIL ") + "list-tools (status)" + detail)
    if not connected: failures.append("list-tools")

    ok, r = call_tool("groupList", {})
    print(("PASS " if ok else "FAIL ") + "groupList" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("groupList")

    ok, r = call_tool("integrationList", {})
    detail = ""
    if ok:
        payload = payload_of(r)
        n = len(payload.get("output", [])) if isinstance(payload, dict) else 0
        detail = f" — {n} integrations"
        if n == 0: ok = False; detail += " (empty: FAIL)"
    print(("PASS " if ok else "FAIL ") + "integrationList" + (detail if ok else " — " + str(r)))
    if not ok: failures.append("integrationList")

    ok, r = call_tool("postsListTool", {"startDate": "2026-01-01T00:00:00", "endDate": "2027-12-31T23:59:59"})
    print(("PASS " if ok else "FAIL ") + "postsListTool" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("postsListTool")

    ok, r = call_tool("mediaListTool", {"page": 1})
    print(("PASS " if ok else "FAIL ") + "mediaListTool" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("mediaListTool")

    ok, r = call_tool("integrationSchema", {"isPremium": False, "platform": "bluesky"})
    print(("PASS " if ok else "FAIL ") + "integrationSchema" + ("" if ok else " — " + str(r)))
    if not ok: failures.append("integrationSchema")

    if with_upload:
        ok, r = call_tool("uploadFromUrlTool", {"url": "https://publisher.staynalive.com/favicon.ico"})
        print(("PASS " if ok else "FAIL ") + "uploadFromUrlTool" + ("" if ok else " — " + str(r)))
        if not ok: failures.append("uploadFromUrlTool")

    if failures:
        print("RESULT: FAIL — broken probes: " + ", ".join(failures))
        return 1
    print("RESULT: PASS — direct local route healthy against publisher.staynalive.com (no cloud relay)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
