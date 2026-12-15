---
name: incident-commander
description: "Incident command structure: declare severity, assign roles, run the response clock, and keep one voice in charge until the incident closes."
---

# Incident Commander - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/incident-commander/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** Gives Worf the command frame for an active security incident on the ship: severity declaration, role assignment, and the discipline of one incident, one commander, one log.

**When Worf invokes it:** Whenever an incident is declared - by the posture watch, by triage, or by the owner.

**Worf constraints:** Worf commands incidents that touch the vault or the ship's posture. Incidents on other surfaces are handed to the crew's commander with Worf in a supporting (evidence and revocation) seat.
