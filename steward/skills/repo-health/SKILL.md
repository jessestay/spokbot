---
name: repo-health
description: "One-command repository health audit: standard files, GitHub configuration, branch protection, documentation and code hygiene, scored with prioritized fixes."
---

# Repo Health - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/repo-health/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Supporting hygiene check under the GitHub operations standard: the scored, repeatable version of 'is this repo looked after', useful as the posture cadence's repo line.

**When Worf invokes it:** On the posture cadence for the steward's own repo, and when a new repo joins the ship's fleet.

**Worf constraints:** Hygiene scores are reported as findings. Fixes follow the same rule as host findings: proposed, not applied unattended.
