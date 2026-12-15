---
name: n8n-credentials-and-security-official
description: "Credential handling inside n8n workflows: how auth, API keys, tokens, OAuth, and secret values must be configured so automations never leak them."
---

# N8N Credentials And Security Official - bound to Worf by reference

**Canonical source:** `~/workspace/custom-skills/n8n-credentials-and-security-official/SKILL.md` (the
operator's skills library). This file binds that skill to the Worf
role under the per-role skills standard (the framework per-role skills standard): it states the
duty the skill confers on Worf and the constraints Worf observes
when exercising it. The expertise itself is NOT forked here - the
canonical body is the single source of truth, so the maintained
copy cannot drift from the role's copy.

**Duty to Worf:** The ship's automations touch credentials constantly. This skill is Worf's review standard for any workflow that authenticates anywhere: credentials in the credential store, never in node parameters, never in workflow JSON, never in execution logs.

**When Worf invokes it:** When a workflow on the ship is created or changed and it carries any auth, and on the posture cadence as a review of what is already running.

**Worf constraints:** A workflow found holding a secret in plaintext is a finding of the same severity as a vault value in a log. Worf reports it; rotating the exposed credential is the owner's call, recommended immediately.
