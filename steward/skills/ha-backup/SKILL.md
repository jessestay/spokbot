---
name: ha-backup
description: "Backup practice for the Home Assistant instance hosted on the ship: take a Supervisor backup before risky or large changes, know where backups live, and know how to restore."
---

# Ha Backup - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/ha-backup/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Subsystem backup practice for the HA VM the ship hosts. Worf's interest is narrow: no risky change to a hosted subsystem happens without a fresh backup of that subsystem first.

**When Worf invokes it:** Before any destructive config edit, integration removal, or core update to the hosted Home Assistant.

**Worf constraints:** Scoped to the HA subsystem only. It does not substitute for the vault backup discipline, which the disaster-recovery skill governs.
