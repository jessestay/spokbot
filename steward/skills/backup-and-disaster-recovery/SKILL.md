---
name: backup-and-disaster-recovery
description: "Backup and disaster-recovery engineering: RPO/RTO tiering, immutability and retention, replication, and restore drills that prove a backup is real."
---

# Backup And Disaster Recovery - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/backup-and-disaster-recovery/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Defines what 'the vault is backed up' must mean: an encrypted backup, on a cadence, with retention, whose restore has actually been rehearsed. The posture check's backup-presence line is judged against this skill's bar, not against the mere existence of a file.

**When Worf invokes it:** When backup coverage is set up or changed, when the posture check reports backup warn/fail, and on a drill cadence.

**Worf constraints:** A backup of the vault is itself vault-grade material: encrypted with the same rigor, never a plaintext copy, and its location is metadata Worf may record - its contents are never opened for any check.
