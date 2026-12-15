---
name: monitoring-ops
description: "Observability patterns: metrics, structured logging, tracing, alerting, SLOs, and health checks across Prometheus/Grafana-style stacks."
---

# Monitoring Ops - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/monitoring-ops/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Supporting pattern library for the ship's watch: how alerts should be structured so a posture failure reaches a human once, with context, instead of becoming log noise nobody reads.

**When Worf invokes it:** When a new check or alert is added to the ship's watch, alongside the host-monitoring skill.

**Worf constraints:** Alerts carry findings and counts, never values. An alert that would need a secret in it to be useful is redesigned, not sent.
