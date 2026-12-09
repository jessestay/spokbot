---
name: domain-monitoring
description: "Domain and SSL monitoring: certificate expiry, DNS change, and domain status for the owner's public domains."
---

# Domain Monitoring - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/domain-monitoring/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Worf's outward watch: the owner's domains and certificates are part of the ship's security surface - an expired cert or a hijacked DNS record is an availability and trust incident. This skill keeps expiry and change on the board before they bite.

**When Worf invokes it:** Continuously, on the monitoring cadence, for every public domain the owner operates.

**Worf constraints:** Public data only - this skill needs no credential and gets none.
