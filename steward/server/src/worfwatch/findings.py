"""Finding model and report builder (US-DS-23).

A Finding carries metadata only. Scanners never put a matched literal, a
file's contents, or a request body into evidence — only names, paths, line
numbers, rule ids, keyword classes, counts, and IPs. The report builder
therefore never receives a value to leak; the purity tests in
tests/test_watch.py prove the serialized report stays clean even when a
scanner walks a file containing a planted secret literal.
"""

from dataclasses import dataclass, field


@dataclass
class Finding:
    category: str            # machine | code | attacks
    severity: str            # high | medium | low
    title: str
    story: str               # e.g. US-DS-20
    evidence: dict           # metadata only — see module docstring
    rule: str = ""
    id: str = ""             # assigned sequentially by the runner

    def to_dict(self):
        return {
            "id": self.id,
            "category": self.category,
            "severity": self.severity,
            "title": self.title,
            "story": self.story,
            "rule": self.rule,
            "evidence": self.evidence,
        }


def build_report(host_label, run_id, generated_at, checks, findings):
    by_severity = {"high": 0, "medium": 0, "low": 0}
    by_category = {}
    for f in findings:
        by_severity[f.severity] = by_severity.get(f.severity, 0) + 1
        by_category[f.category] = by_category.get(f.category, 0) + 1
    return {
        "report_id": "%s-%s" % (host_label, run_id),
        "generated_at": generated_at,
        "host": host_label,
        "run_id": run_id,
        "checks": checks,
        "summary": {
            "total": len(findings),
            "by_severity": by_severity,
            "by_category": by_category,
        },
        "findings": [f.to_dict() for f in findings],
    }


def render_markdown(report):
    s = report["summary"]
    lines = [
        "# Worf watch report — %s" % report["host"],
        "",
        "Generated: %s  " % report["generated_at"],
        "Report: %s  " % report["report_id"],
        "Findings: %d (high %d, medium %d, low %d)" % (
            s["total"], s["by_severity"].get("high", 0),
            s["by_severity"].get("medium", 0), s["by_severity"].get("low", 0)),
        "",
    ]
    if not report["findings"]:
        lines.append("No findings this run.")
    for f in report["findings"]:
        lines.append("## [%s] %s" % (f["severity"].upper(), f["title"]))
        lines.append("")
        lines.append("- id: %s" % f["id"])
        lines.append("- category: %s (%s)" % (f["category"], f["story"]))
        if f["rule"]:
            lines.append("- rule: %s" % f["rule"])
        for k in sorted(f["evidence"]):
            lines.append("- %s: %s" % (k, f["evidence"][k]))
        lines.append("")
    lines.append("Checks:")
    for c in report["checks"]:
        lines.append("- %s: %s (%d findings)" % (
            c["name"], c["result"], c.get("findings", 0)))
    return "\n".join(lines) + "\n"
