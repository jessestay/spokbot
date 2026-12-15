---
name: linux-patch-manager
description: "Patch posture for Linux machines: check, classify, and plan updates - security first - with snapshot, approval, staged rollout, verification, and rollback. Check and report only; patching always needs explicit approval."
---

# Linux Patch Manager - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/linux-patch-manager/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** The patch discipline Worf applies to any Linux ship it serves on, and the model for patch reporting on every platform: pending updates are classified (security vs other), reported as findings, and applied only inside an approved window with a rollback path.

**When Worf invokes it:** On the posture cadence for Linux hosts, and the standing model for how the Windows posture check reports its update findings.

**Worf constraints:** No auto-patching, ever, on any platform. A pending security update is a warn-level finding with a recommended window, not a silent fix.
