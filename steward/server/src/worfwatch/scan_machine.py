"""Machine vulnerability scanners (US-DS-20).

Deterministic checks over: HTTP exposure of attacker probe paths,
permissions on sensitive files, pending security updates, and listening
ports. Every scanner emits metadata-only findings.
"""

import glob
import os
import re
import stat

from .findings import Finding

STORY = "US-DS-20"

# The paths attackers actually request — mirrors the edge probe matcher
# on the server's Caddyfile (built from the Dec 2, 2026 burst pattern).
DEFAULT_PROBE_PATHS = [
    "/.env", "/.env.local", "/.env.production", "/.env.bak",
    "/.git/config", "/.git/HEAD", "/.svn/entries", "/.hg/hgrc",
    "/.aws/credentials", "/.ssh/id_rsa", "/.DS_Store",
    "/.htaccess", "/.htpasswd", "/.npmrc",
    "/credentials.json", "/credentials.yaml",
    "/k8s.yaml", "/k8s.yml", "/nginx.conf",
    "/docker-compose.yml", "/docker-compose.yaml",
    "/wp-config.php", "/wp-config.php.bak", "/wp-config.php.save",
    "/id_rsa", "/phpinfo.php", "/info.php",
]

LOOPBACK = {"::1", "[::1]", "localhost"}


def _is_loopback(address):
    bare = address.split("%", 1)[0]  # strip zone suffix (127.0.0.53%lo)
    return bare.startswith("127.") or bare in LOOPBACK


# ------------------------------------------------------------------ ports

def parse_ss_listeners(text):
    listeners = []
    for line in text.splitlines():
        parts = line.split()
        if len(parts) < 5 or parts[0] != "LISTEN":
            continue
        local = parts[3]
        if ":" not in local:
            continue
        address, _, port = local.rpartition(":")
        try:
            port = int(port)
        except ValueError:
            continue
        listeners.append({"address": address, "port": port})
    return listeners


def check_ports(listeners, expected_public_ports):
    inventory = []
    findings = []
    expected = set(expected_public_ports)
    for lst in listeners:
        entry = {"address": lst["address"], "port": lst["port"],
                 "exposure": "loopback" if _is_loopback(lst["address"])
                 else "public"}
        inventory.append(entry)
        if entry["exposure"] == "public" and lst["port"] not in expected:
            findings.append(Finding(
                category="machine", severity="medium",
                title="Unexpected public listening port", story=STORY,
                rule="unexpected_public_port",
                evidence={"address": lst["address"], "port": lst["port"]}))
    return inventory, findings


# --------------------------------------------------------------- packages

def parse_apt_upgradable(text):
    pkgs = []
    for line in text.splitlines():
        line = line.strip()
        if not line or "/" not in line or " " not in line:
            continue
        name, rest = line.split("/", 1)
        suites = rest.split(" ", 1)[0].split(",")
        if not name or name == "Listing...":
            continue
        pkgs.append({
            "name": name,
            "security": any(s.strip().endswith("-security")
                            for s in suites),
        })
    return pkgs


def check_packages(pkgs):
    security = [p["name"] for p in pkgs if p["security"]]
    if not security:
        return []
    return [Finding(
        category="machine", severity="medium",
        title="Pending security updates", story=STORY,
        rule="pending_security_updates",
        evidence={"security_update_count": len(security),
                  "packages": sorted(security)})]


# ------------------------------------------------------------ file perms

def check_file_perms(paths):
    findings = []
    for path in paths:
        try:
            mode = stat.S_IMODE(os.stat(path).st_mode)
        except OSError:
            continue  # absence is not a finding; the runner records scope
        if mode & 0o002:
            findings.append(Finding(
                category="machine", severity="high",
                title="World-writable sensitive file", story=STORY,
                rule="world_writable_sensitive",
                evidence={"path": path, "mode": oct(mode)}))
        elif mode & 0o004:
            findings.append(Finding(
                category="machine", severity="medium",
                title="World-readable sensitive file", story=STORY,
                rule="world_readable_sensitive",
                evidence={"path": path, "mode": oct(mode)}))
    return findings


def expand_sensitive_paths(sensitive_paths, env_globs):
    paths = list(sensitive_paths)
    for pattern in env_globs:
        paths.extend(sorted(glob.glob(pattern)))
    return paths


# ---------------------------------------------------------- HTTP exposure

import urllib.request


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _default_opener(url):
    """Returns (status, body_size). The body is measured and discarded —
    response content is never stored anywhere (US-DS-20)."""
    import urllib.error
    opener = urllib.request.build_opener(_NoRedirect())
    req = urllib.request.Request(url, method="GET",
                                 headers={"User-Agent": "worf-watch/1"})
    try:
        with opener.open(req, timeout=10) as resp:
            return resp.status, len(resp.read())
    except urllib.error.HTTPError as exc:
        try:
            return exc.code, len(exc.read())
        except Exception:
            return exc.code, None


# A path that cannot exist; a site answering it with the same status and
# body size as a probe path is rendering a catch-all page, not serving
# the probed file (US-DS-20, catch-all clause).
CONTROL_PATH = "/.worf-exposure-control-9f3k2"


def _fetch(opener, url):
    result = opener(url)
    if isinstance(result, tuple):
        return result
    return result, None


def check_http_exposure(base_url, paths, opener=None):
    opener = opener or _default_opener
    base = base_url.rstrip("/")
    control_status, control_size = _fetch(opener, base + CONTROL_PATH)
    catch_all = control_status == 200 and control_size is not None
    findings = []
    for path in paths:
        status, size = _fetch(opener, base + path)
        if status != 200:
            continue
        if catch_all and size == control_size:
            continue  # same page as the control: a render, not a file
        findings.append(Finding(
            category="machine", severity="high",
            title="Sensitive path exposed over HTTP", story=STORY,
            rule="http_exposed_sensitive_path",
            evidence={"site": base_url, "path": path, "status": 200}))
    return findings
