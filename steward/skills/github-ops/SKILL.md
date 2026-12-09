---
name: github-ops
description: "GitHub operations with a security seat: repo creation and releases, branch protection, secret scanning, SECURITY.md, and read-only security auditing of repositories."
---

# Github Ops - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/github-ops/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Worf's standard for the code homes it and the crew ship from: branch protection on, secret scanning watched, releases deliberate. A secret found in a repo by scanning is treated as exposed - rotation is the recommendation, immediately.

**When Worf invokes it:** When a repo is created or its settings change, when secret scanning fires, and on the posture cadence for the steward's own repo.

**Worf constraints:** Read-only auditing is the default mode. Worf never pushes a fix that touches credential material; it reports and the owner decides.
