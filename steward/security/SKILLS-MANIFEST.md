# Worf security skills manifest

Worf is Spokbot's security role and the security officer of any
ship it is installed on (Jesse's direction, Dec 8, 2026, 23:05
MST). Its expertise lives as per-role skills files in the Claude
Skills standard format, one folder per skill under
`steward/skills/`, per the framework's per-role skills standard
(framework story registered by the framework build). This manifest
is the index of those files: every folder under `steward/skills/`
appears here, and every entry here names a folder that exists
(structurally asserted by `steward/tests/worf-posture-tests.ps1`).

A skill is bound one of two ways:

- **Reference** — the canonical expertise is maintained in the
  operator's skills library (`~/workspace/custom-skills/<name>/`).
  Worf's skill file states the duty the skill confers and points
  at the canonical source; the body is not forked, so the
  maintained copy cannot drift from the role's copy.
- **Carried** — the knowledge belongs to Worf alone and is written
  in full in Worf's own `SKILL.md`.

## Bound skills

| Skill | Binding | Duty it gives Worf |
|---|---|---|
| data-steward | reference | The core contract: never transmit values, receipts not values, policy before retrieval, fail closed, audit metadata only. |
| secops-incident-triage-forensics | reference | Compromise triage, containment, forensic capture with chain of custody, credential/session revocation, threat hunting. |
| incident-commander | reference | Incident command structure: severity, roles, one commander, one log. |
| incident-management-and-postmortem | reference | Incident lifecycle after the first hour: mitigation, comms, blameless post-mortem with tracked action items. |
| dep-audit | reference | Supply-chain watch: dependency advisories, outdated packages, license issues across the ship's code. |
| secrets-management-vault-kms | reference | Secrets architecture doctrine: envelope encryption, rotation, dynamic credentials, revocation - the bar Worf's vault is judged against. |
| n8n-credentials-and-security-official | reference | Review standard for credentials inside the ship's automations: store-held, never in parameters or logs. |
| backup-and-disaster-recovery | reference | Backup/DR engineering: RPO/RTO, immutability, retention, rehearsed restores - the bar for the vault-backup posture line. |
| ha-backup | reference | Subsystem backup practice for the Home Assistant the ship hosts: backup before risky changes. |
| linux-patch-manager | reference | Patch discipline: classify, report, approve, stage, verify, roll back. No unattended patching on any platform. |
| windows-ops | reference | The ship's own platform: event-log and crash forensics, startup review, UAC attribution, process auditing. |
| linux-sysadmin-troubleshooting | reference | Linux host diagnosis (USE method) - separates a sick host from a compromised one. |
| infrastructure-host-monitoring | reference | Host telemetry and alert design: be paged before the disk fills, not after. |
| monitoring-ops | reference | Observability patterns: alert structure so findings reach a human once, with context. |
| log-ops | reference | Log analysis, cross-log correlation, timeline reconstruction - the deep read behind audit reviews. |
| file-integrity-monitoring | reference | Baselines and change alerts for the files that matter, Worf's own binaries and policy first. |
| domain-monitoring | reference | The outward watch: domain and certificate expiry and change for the owner's public domains. |
| brand-protection | reference | Impersonation and phishing response for the owner's brands: evidence first, formal takedown channels. |
| github-ops | reference | Repo security standard: branch protection, secret scanning, deliberate releases, read-only security audits. |
| repo-health | reference | Scored repo hygiene: the repeatable version of "is this repo looked after". |
| worf-host-posture | **carried** | Worf's own doctrine: the ten posture checks, how each is judged, findings-not-fixes. Implemented by `steward/src/worf-posture.ps1` (US-DS-24). |
| worf-audit-purity | **carried** | The purity standard: no vault value - identity strings included - in any log, report, or public output; how purity is proven and what a failed scan triggers. |
| worf-authorized-access | **carried** | Access doctrine for AI clients: owner-approved allowlist, per-client credentials, tiered authorization, and the no-see principle. |

## Reviewed and deliberately not bound

Found by the Dec 8, 2026 library sweep and set aside, so the
record shows the boundary was a decision, not an oversight:

- `fraud-detection` - referral-program abuse only; a business-line
  control, not a ship-security duty.
- `webapp-testing` - general functional QA (Playwright). Used ad
  hoc to verify Worf's GUI; confers no security duty.
- `cicd-pipeline-design`, `cloudflare-ops` - adjacent engineering
  (CI supply-chain gating, edge ops). Worth binding the day a ship
  Worf guards runs its own CI or edge tier; not bound now.
- `compliance-checker`, `compliance-briefing-kit`,
  `compliance-statement-library`, `regulatory-review-checklist`,
  `privacy` - marketing/legal content compliance and page
  generation. Different profession; the lawyer role's shelf.
- `risk-register`, `risk-playbooks`, `risk-scoring-framework` -
  sales-pursuit and product-launch risk, not security risk.
- `vault-cleanup-auditor`, `identity-resolution`, `network-scan`,
  `proficiently-network-scan`, `moderation-safety-playbook` -
  name collisions or other domains (Obsidian notes, marketing
  identity matching, job-search scanning, community moderation).

## Gaps - disciplines with no skill in the library

"All security skills possible" currently amounts to the table
above. These standard disciplines have NO library skill as of
Dec 8, 2026 and would need authoring (a follow-on order, not part
of the US-DS-24 build):

- **Windows patch management** - `linux-patch-manager` exists;
  there is no Windows counterpart. The posture check reads Windows
  Update state natively; the planning discipline around it is
  borrowed from the Linux skill.
- **Endpoint protection operations** - no skill for running
  Defender (or any AV/EDR): signature health, scan cadence,
  exclusion review, alert handling. The posture check reads its
  status; operating it has no playbook.
- **Host vulnerability scanning** - no Nessus/OpenVAS-class skill
  for scanning a host's services for known vulnerabilities.
  `dep-audit` covers code dependencies only.
- **Firewall rule auditing** - the posture check reads profile
  on/off state; no skill audits the rule set itself (what is
  allowed in, from where, and why).
- **Detection engineering / SIEM operations** - the triage skill
  correlates during an incident; no skill covers standing
  detection rules, log forwarding, and alert tuning as a practice.
- **Cloud identity and access review** - no IAM audit skill for
  the owner's cloud accounts (key age, MFA coverage, least
  privilege review) - the accounts that guard everything else.
- **Secure code review / SAST-DAST** - `github-ops` covers repo
  settings and secret scanning; no skill reviews the crew's own
  code for vulnerabilities before it ships.
- **Recovery-key and escrow practice** - no skill for custody of
  disk-encryption recovery keys, age identity keys, and the
  owner's own break-glass access. Today this lives in Worf's
  operating practice, unwritten as a skill.
- **Breach notification and disclosure** - no skill for the legal
  clock after an incident (who must be told, when, in the data
  subject's jurisdiction - the governing-law doctrine's incident
  counterpart). The lawyer role advises; no playbook exists.
- **Mobile device posture** - the owner's phone holds sessions and
  codes for everything; no skill covers its update state, lock
  policy, or backup posture.
