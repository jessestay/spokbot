---
name: linux-sysadmin-troubleshooting
description: "Linux host diagnosis with the USE method: load, memory pressure and OOM, disk and inode exhaustion, I/O wait, hung processes, socket and DNS failures."
---

# Linux Sysadmin Troubleshooting - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/linux-sysadmin-troubleshooting/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Supporting diagnosis skill for Linux ships and for the Linux guests the ship hosts: separates a sick host from a compromised one before the incident skills are invoked.

**When Worf invokes it:** When a Linux host or guest is degraded, crawling, or unresponsive and the cause is not yet known.

**Worf constraints:** Diagnosis only. If the evidence turns toward compromise, this skill hands over to triage and forensics and stops touching the host.
