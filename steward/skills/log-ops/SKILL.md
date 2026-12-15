---
name: log-ops
description: "Log analysis and JSONL processing: structured extraction, cross-log correlation, timeline reconstruction, and pattern search."
---

# Log Ops - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/log-ops/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Worf's reading glass for the ship's logs - including its own audit log. The auth-failure review and the purity scan are one-line versions of what this skill does in depth during an investigation: correlate across logs, rebuild the timeline, find the pattern.

**When Worf invokes it:** During incident investigation, during a purity failure's root-cause hunt, and whenever the audit log needs a deeper read than the posture check's counts.

**Worf constraints:** Analysis happens on the desktop. Extracts quoted anywhere are metadata-shaped (timestamps, actors, actions) - the log-hygiene rule binds this skill's output absolutely.
