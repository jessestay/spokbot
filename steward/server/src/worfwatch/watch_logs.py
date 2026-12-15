"""Attack detection from logs (US-DS-22).

Two sources: the SSH auth log (failed-password brute force) and the
Caddy journal (probe bursts). For Caddy entries the real client IP is
the Cf-Connecting-Ip header where present (the site sits behind
Cloudflare), else the request's remote/client IP. Only IPs, counts, and
the window are ever recorded — never headers beyond the IP, never bodies.
"""

import json
import re
from collections import Counter

from .findings import Finding

STORY = "US-DS-22"

AUTH_FAIL_RE = re.compile(
    r"Failed password for .*? from ([0-9a-fA-F.:]+) port \d+")

PROBE_RE = re.compile(
    r"(?i)(^|/)(\.(env[^/]*|git|svn|hg|aws|ssh)(/|$)|"
    r"credentials[^/]*\.json$|k8s\.ya?ml$|nginx\.conf$|"
    r"docker-compose\.ya?ml$|wp-config[^/]*$|id_rsa[^/]*$|"
    r"phpinfo[^/]*$|\.ds_store$|\.htaccess$|\.htpasswd$|\.npmrc$)")


def is_probe_path(uri):
    path = uri.split("?", 1)[0].split("#", 1)[0]
    return bool(PROBE_RE.search(path))


def parse_auth_failures(lines):
    counts = Counter()
    for line in lines:
        m = AUTH_FAIL_RE.search(line)
        if m:
            counts[m.group(1)] += 1
    return counts


def parse_caddy_probes(lines):
    counts = Counter()
    for line in lines:
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        request = entry.get("request") or {}
        uri = request.get("uri") or ""
        if not uri or not is_probe_path(uri):
            continue
        headers = request.get("headers") or {}
        cf = headers.get("Cf-Connecting-Ip") or headers.get(
            "cf-connecting-ip")
        if cf:
            ip = cf[0]
        else:
            ip = request.get("client_ip") or request.get("remote_ip")
        if ip:
            counts[ip] += 1
    return counts


def check_attacks(auth_counts, probe_counts, thresholds):
    findings = []
    for ip, count in sorted(probe_counts.items()):
        if count >= thresholds["probe"]:
            findings.append(Finding(
                category="attacks", severity="high",
                title="Probe burst from one IP", story=STORY,
                rule="probe_burst",
                evidence={"ip": ip, "count": count,
                          "source": "caddy_journal",
                          "threshold": thresholds["probe"]}))
    for ip, count in sorted(auth_counts.items()):
        if count >= thresholds["ssh"]:
            findings.append(Finding(
                category="attacks", severity="high",
                title="SSH brute-force pattern from one IP", story=STORY,
                rule="ssh_bruteforce",
                evidence={"ip": ip, "count": count,
                          "source": "auth_log",
                          "threshold": thresholds["ssh"]}))
    return findings
