# Data Steward stories — Worf, Phase 4: security officer of its ship

Jesse's direction (Dec 8, 2026, 23:05 MST): "Worf also needs all
security skills possible installed. Ultimately, Worf is responsible
for the security of any 'ship' it's on." Worf is the security
officer of whatever machine it is installed on — today that is the
owner's desktop. Its security expertise is bound as Worf's own
per-role skills under the framework's per-role skills standard
(framework story registered by the framework build): nineteen security skills from the operator's library
bound by reference, three skills authored for Worf itself, all
indexed in `steward/security/SKILLS-MANIFEST.md`, files in
`steward/skills/`.

This file is separate from the Dec 8 credential-intake stories file
so concurrent builds do not collide; numbering continues the US-DS
series.

Design agreements for this phase:

- **Findings, not fixes.** A posture check reports. It remediates
  nothing on the host — remediation is a separate, owner-visible
  order. (Worf's own log-hygiene cleanup proceeds under its own
  standing rule; that is Worf cleaning its own house, not host
  remediation.)
- **Metadata and findings only.** A posture report never contains a
  credential value, a one-time-code seed or code, or personal
  information. It may name the machine (the ship's own identifier),
  counts, states, port numbers, and process names — nothing that
  belongs to a person.
- **The purity standard applies to the report itself.** The report
  is scanned against every vault value before it is returned, the
  same audit-purity standard (US-DS-03) the audit log is held to —
  identity strings included, per the owner's log-hygiene rule
  (Dec 8, 2026, 22:57 MST).

---

## Phase 4 — Security officer

### US-DS-24 — Worf, security officer of its ship — 8 pts

As the data owner, I want Worf to stand watch over the security
posture of any machine it is installed on — checking update state,
firewall, disk encryption, endpoint protection, local accounts,
listening ports against an expected set, its own vault's integrity
and audit purity, auth failures in its own audit log, and the
presence of a vault backup — so that the ship Worf guards is
provably looked after, and every weakness surfaces as a finding I
can act on instead of a surprise.

Acceptance criteria:

- Given Worf installed on a host, When the posture check runs, Then
  it returns a structured receipt naming the machine and one result
  per check — OS update state, firewall profiles, disk encryption,
  endpoint protection, local accounts, listening ports vs the
  expected set, vault integrity, audit purity, auth-failure review,
  vault backup presence — each `pass`, `warn`, `fail`, or `unknown`
  with a one-line evidence string, plus an overall verdict.
- Given a check whose state cannot be read (privilege, missing
  tooling), When the posture check runs, Then that check reports
  `unknown` with the reason — the check never guesses and never
  silently passes.
- Given any vault value (a credential, a seed, or an identity
  string), When the posture report is produced, Then the value
  appears nowhere in it: the report is scanned against all vault
  values in memory before it is returned, and any match fails the
  run closed.
- Given local accounts on the host, When the accounts check reports,
  Then it reports counts and risk flags only (enabled count,
  administrator count, guest-enabled) — never an account name.
- Given a listener on a port outside the expected set, When the
  ports check reports, Then it names the port and the owning process
  and marks the check `warn`; an expected listener is not a finding.
- Given blocked decisions in Worf's own audit log, When the
  auth-failure review runs, Then it reports the count of blocked
  decisions in the last 7 days by reason class — metadata the audit
  already holds, nothing more.
- Given the posture check completes, When its receipt is written,
  Then exactly one audit line records the run (action, overall
  verdict, per-check tallies) — metadata only, held to the same
  purity standard.
- Given the host needs a change the check found (an update pending,
  encryption off, an unexpected listener), When the report is read,
  Then nothing on the host has been changed by the check itself;
  remediation waits for a separate order.
