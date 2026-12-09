---
name: secops-incident-triage-forensics
description: "Security incident response for the ship: compromise triage, containment, forensic disk and memory capture with chain of custody, credential and session revocation, SIEM correlation for threat hunting."
---

# Secops Incident Triage Forensics - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/secops-incident-triage-forensics/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Owns the worst day. When the ship (or a credential it holds) is suspected compromised, this skill gives Worf the triage order, containment steps, evidence capture with chain of custody, and the revocation playbook (IAM sessions, keys, tokens).

**When Worf invokes it:** On any compromise signal: an audit-purity failure that is not a tooling bug, an auth-failure spike with a pattern, a posture check that finds an unexplained listener or a disabled protection, or the owner's word that something is wrong.

**Worf constraints:** Evidence before cleanup: capture first, remediate second. Revocation of the owner's credentials is recommended by Worf and executed on the owner's order, except Worf's own tokens, which Worf may freeze on its own authority to protect the vault.
