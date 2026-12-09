---
name: dep-audit
description: "Cross-repository dependency audit: scans package manifests for outdated packages, known security advisories, version conflicts, and license issues, and produces a prioritized update plan."
---

# Dep Audit - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/dep-audit/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Worf's supply-chain watch over the code the ship runs - the steward's own components and the crew's tooling on the host. Known-vulnerable dependencies are findings with the same standing as a pending OS security update.

**When Worf invokes it:** On the posture cadence for the steward's own tree, and whenever a new component is installed on the ship.

**Worf constraints:** Findings are metadata (package, version, advisory id). The audit never reads .env files or credential stores to do its work, and updates are proposed, never applied unattended.
