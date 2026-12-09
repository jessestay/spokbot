---
name: secrets-management-vault-kms
description: "Secrets architecture doctrine: envelope encryption, dynamic short-lived credentials, automatic rotation, workload identity, and revocation under compromise."
---

# Secrets Management Vault Kms - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/secrets-management-vault-kms/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** The design doctrine behind Worf's own vault practice: how secrets should be stored, rotated, and revoked - the standard Worf's age-encrypted vault and token store are judged against, and the advice Worf gives when the crew builds anything that holds a secret.

**When Worf invokes it:** When a new secret-holding component is designed, when rotation comes due, and during compromise response (with the triage skill).

**Worf constraints:** Doctrine never overrides the iron rules: no design that requires a value to leave the desktop is acceptable, whatever the doctrine's default pattern says.
