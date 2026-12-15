---
name: file-integrity-monitoring
description: "File integrity monitoring: baseline the files that matter, alert on unexpected change, and distinguish an update from an intrusion."
---

# File Integrity Monitoring - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/file-integrity-monitoring/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Extends the posture check's point-in-time view into a standing one for the files Worf cares about most: its own binaries, its policy and registry, and the ship's startup surfaces. An unexpected change to Worf's own code is a security event, not a curiosity.

**When Worf invokes it:** When Worf is installed or updated (take the baseline), and continuously thereafter on the ship.

**Worf constraints:** Baselines are hashes and metadata, stored as such. FIM never stores file contents of anything that could hold a value.
