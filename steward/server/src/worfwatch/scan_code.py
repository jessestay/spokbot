"""Static code flaw scan (US-DS-21).

Line-based, deterministic checks over the machine's own code. The secret
rule records the keyword CLASS only — the matched literal is never read
into a finding (the capture group is discarded at match time).
"""

import os
import re
import stat

from .findings import Finding

STORY = "US-DS-21"

SECRET_RE = re.compile(
    r"(?i)\b(password|passwd|secret|api[_-]?key|access[_-]?token|"
    r"auth[_-]?token|private[_-]?key)\b\s*[:=]\s*['\"]([^'\"]{8,})['\"]")
PLACEHOLDER_MARKERS = ("example", "changeme", "change-me", "placeholder",
                       "xxx", "your-", "your_", "<", ">", "$", "{", "}")
WP_DEBUG_TRUE_RE = re.compile(
    r"(?i)define\(\s*['\"]WP_DEBUG['\"]\s*,\s*true\s*\)")
DISPLAY_ERRORS_RE = re.compile(
    r"(?i)(display_errors\s*=\s*(on|1|true)|"
    r"ini_set\(\s*['\"]display_errors['\"]\s*,\s*['\"]?(1|on|true))")
PY_DEBUG_RE = re.compile(r"^\s*DEBUG\s*=\s*True\b")
SUPERGLOBALS = ("$_GET", "$_POST", "$_REQUEST", "$_COOKIE")
QUERY_RE = re.compile(
    r"(?i)(->query\s*\(|::query\s*\(|mysql_query\s*\(|"
    r"\b(SELECT|INSERT|UPDATE|DELETE)\b)")
EVAL_RE = re.compile(r"\beval\s*\(")

SCAN_EXTENSIONS = {".php", ".py", ".js", ".ps1", ".json", ".yml", ".yaml",
                   ".ini", ".conf", ".env"}
MAX_FILE_BYTES = 2 * 1024 * 1024


def _finding(rule, severity, path, line, extra=None):
    evidence = {"path": path}
    if line is not None:
        evidence["line"] = line
    if extra:
        evidence.update(extra)
    return Finding(category="code", severity=severity,
                   title="Code flaw: %s" % rule, story=STORY,
                   rule=rule, evidence=evidence)


def scan_file(path):
    findings = []
    try:
        mode = stat.S_IMODE(os.stat(path).st_mode)
    except OSError as exc:
        raise OSError("stat_failed: %s" % exc.__class__.__name__)
    if mode & 0o002:
        findings.append(_finding("world_writable_code", "medium", path,
                                 None, {"mode": oct(mode)}))
    ext = os.path.splitext(path)[1].lower()
    try:
        if os.path.getsize(path) > MAX_FILE_BYTES:
            return findings
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            lines = fh.readlines()
    except OSError as exc:
        raise OSError("read_failed: %s" % exc.__class__.__name__)
    for lineno, line in enumerate(lines, start=1):
        if ext in (".php", ".py", ".js", ".json", ".yml", ".yaml",
                   ".ini", ".conf", ".env", ".ps1"):
            m = SECRET_RE.search(line)
            if m:
                value = m.group(2)
                lowered = value.lower()
                if not any(marker in lowered
                           for marker in PLACEHOLDER_MARKERS):
                    findings.append(_finding(
                        "hardcoded_secret", "high", path, lineno,
                        {"keyword_class": m.group(1).lower()}))
        if ext == ".php":
            if WP_DEBUG_TRUE_RE.search(line):
                findings.append(_finding("debug_enabled", "medium",
                                         path, lineno))
            if DISPLAY_ERRORS_RE.search(line):
                findings.append(_finding("debug_enabled", "medium",
                                         path, lineno))
            if (any(sg in line for sg in SUPERGLOBALS)
                    and QUERY_RE.search(line)):
                findings.append(_finding("superglobal_in_query", "high",
                                         path, lineno))
            if EVAL_RE.search(line):
                findings.append(_finding("unsafe_eval", "high",
                                         path, lineno))
        if ext == ".py" and PY_DEBUG_RE.search(line):
            findings.append(_finding("debug_enabled", "medium",
                                     path, lineno))
    return findings


def scan_root(root):
    """Returns (findings, errors). An unreadable root is an error entry,
    never a silent pass (US-DS-20/US-DS-22 doctrine, applied to code)."""
    if not os.path.isdir(root):
        return [], [{"check": "code_scan", "root": root,
                     "error": "root_not_found"}]
    findings = []
    errors = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames
                             if d not in ("node_modules", ".git",
                                          "vendor"))
        for name in sorted(filenames):
            if os.path.splitext(name)[1].lower() not in SCAN_EXTENSIONS \
                    and name != "wp-config.php":
                continue
            path = os.path.join(dirpath, name)
            try:
                findings.extend(scan_file(path))
            except OSError as exc:
                errors.append({"check": "code_scan", "root": root,
                               "error": str(exc), "path": path})
    return findings, errors
