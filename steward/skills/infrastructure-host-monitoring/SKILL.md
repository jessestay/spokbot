---
name: infrastructure-host-monitoring
description: "Fleet-grade host telemetry: node_exporter and cAdvisor collection, PromQL alert rules for CPU saturation, memory pressure, I/O wait, and disk-fill prediction."
---

# Infrastructure Host Monitoring - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/infrastructure-host-monitoring/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** The standing-watch pattern behind the posture cadence: what to collect from a host continuously, and how to be paged before a filesystem fills rather than after. On a single-ship deployment it is the design reference for Worf's periodic checks and thresholds.

**When Worf invokes it:** When monitoring is set up or tuned for a ship, and when a posture threshold needs a defensible value.

**Worf constraints:** Telemetry is metadata. Collection that would capture credential material or user content is out of bounds, however useful it would be.
