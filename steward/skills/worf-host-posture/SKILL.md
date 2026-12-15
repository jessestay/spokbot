---
name: worf-host-posture
description: "Worf's own host-posture doctrine: the ten checks Worf runs on any ship it is installed on (updates, firewall, disk encryption, endpoint protection, accounts, listening ports, vault integrity, audit purity, auth failures, backup presence), how each is judged, and the findings-not-fixes rule. Implemented by steward/src/worf-posture.ps1 (US-DS-24)."
---

# Worf host posture - authored for Worf

Worf is the security officer of any ship it is installed on. This
skill is the standing watch: what Worf checks, how it judges, and
what it does with a finding. The mechanical run is
`steward/src/worf-posture.ps1`; this file is the doctrine behind it.

## The ten checks

1. **OS updates.** Pending updates counted and classified
   (security vs other) through the platform's own update service.
   Any pending security update is a `warn`. Patching follows the
   patch-manager discipline: snapshot, owner-approved window,
   staged apply, verify, rollback path. Never unattended.
2. **Firewall.** Every profile (domain / private / public or the
   platform equivalent) must be enabled. Any disabled profile is a
   `fail`.
3. **Disk encryption.** Every fixed volume must report protection
   on (BitLocker or the platform equivalent). Off is a `fail`;
   unreadable is `unknown`, never a pass.
4. **Endpoint protection.** Real-time protection on and signatures
   no more than 7 days old. Off is a `fail`; stale signatures
   `warn`.
5. **Local accounts.** Counts and flags only: enabled count, total
   count, administrator count, guest-enabled. An enabled guest
   account is a `warn`. Account names are never reported - they
   are a person's information, and a posture report holds none.
6. **Listening ports.** The ship's listeners are compared against
   an expected set (the steward's own service, the desktop agent,
   and the ship's known hosted services). An unexpected listener is
   a `warn` naming port and owning process - the two facts an
   investigation starts from.
7. **Vault integrity.** The vault file exists, carries an age
   encryption header, decrypts, and its key-name set agrees exactly
   with the registry. A vault that is missing or not encrypted is a
   `fail`.
8. **Audit purity.** Every vault value (credentials, seeds, and
   identity strings alike) is scanned for, in memory, across
   Worf's logs. Any hit is a `fail` and an incident signal, not a
   statistic. See the audit-purity skill.
9. **Auth failures.** Blocked decisions in Worf's audit over the
   last 7 days, counted by reason class. Above the spike threshold
   (default 20) is a `warn` - a spike means someone or something is
   pushing on the policy, and the pattern gets the log-ops and
   triage skills if it does not explain itself.
10. **Vault backup.** A backup of the vault exists in the expected
    locations and is no older than the retention limit (default 35
    days). Judged against the disaster-recovery skill's bar:
    presence is necessary, a rehearsed restore is what makes it
    real - the check reports presence and age, and says so.

## Judging

- Each check is `pass`, `warn`, `fail`, or `unknown`. `unknown`
  always carries the reason it could not read its state and caps
  the overall verdict at `warn`: an unreadable check is never
  silently a pass.
- Overall is the worst of the checks, with `fail` outranking
  `warn`/`unknown` outranking `pass`.
- Evidence is one line per check, built from counts, states, port
  numbers, and process names only.

## Findings, not fixes

The posture run changes nothing on the host. Its only write is one
audit line recording itself. Every finding is a report the owner
acts on - or orders acted on - separately. The single exception is
Worf's own house: log-hygiene items inside Worf's own logs are
cleaned under the audit-purity skill's standing rule.

## Cadence

Run on install, after any host change the owner reports, and on
the standing supervision cadence. A `fail` is surfaced the run it
appears; a `warn` is surfaced in the run's report and tracked
until it clears or the owner accepts it in writing.
