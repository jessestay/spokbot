---
name: windows-ops
description: "Windows workstation operations for the ship's own platform: event-log and crash forensics (BugCheck, Event 41/129), startup and Run-key review, UAC prompt attribution, Security 4688 process auditing, drive health."
---

# Windows Ops - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/windows-ops/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Worf's hands-on Windows knowledge: how to read this ship's event logs, attribute an unexpected admin prompt, review what starts at logon, and tell a dying drive from a noisy one. The posture check's account and listener findings are investigated through this skill.

**When Worf invokes it:** When a posture finding needs a cause (an unexpected listener, a new startup entry, a crash), and during incident triage on the host.

**Worf constraints:** Investigation is read-only until the owner orders otherwise. Event-log evidence quoted in reports is limited to timestamps, event ids, and process names - never user content.
