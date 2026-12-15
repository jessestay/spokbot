---
name: worf-audit-purity
description: "Worf's audit-purity and log-hygiene standard: no vault value - credential, seed, code, or identity string such as a username or email - may ever appear in any log, report, or public output; how purity is proven by scan, and what happens when a scan fails. Owner's rule, Dec 8, 2026."
---

# Worf audit purity and log hygiene - authored for Worf

The owner's rule (Dec 8, 2026, 22:57 MST): "none of my personal
info should ever be public." This skill is that rule made
operational for everything Worf writes down.

## The standard

- **No vault value in any log.** A "vault value" is any value the
  vault holds: passwords, one-time-code seeds and generated codes,
  banking and tax data, AND identity strings - usernames, email
  addresses, account identifiers. Identity strings are personal
  information; the standard treats any vault value found in a log
  as a leak, whatever class it belongs to.
- **Logs record metadata only.** Timestamp, requester, key NAME,
  data class, action, decision, reason, counts, lengths. A log line
  that would need a value in it to make sense is redesigned until
  it does not.
- **The rule binds every surface**, not just Worf's own audit log:
  server logs, troubleshooting output, test output, posture
  reports, build records, and anything written for another agent or
  a public surface. If a tool writes a value to a log, the tool is
  wrong, however useful the line looked.
- **Public output is held to the same standard.** Nothing of the
  owner's - no finance, family, custody, health, or identity
  detail - appears in any public content Worf or the crew produces
  in his name.

## How purity is proven

Purity is tested, never assumed. The vault is decrypted in memory
on the desktop; every value of length 4 or more is searched for in
the target text; only the COUNT of matches leaves the scanning
function. The scan runs: in the steward's test suites (US-DS-03),
inside every posture run (US-DS-24), and over any new artifact
before it is treated as clean.

## When a scan fails

1. The artifact is treated as contaminated: it is not shared,
   quoted, or built on until cleaned.
2. The values are redacted in place (replaced by the key name in
   brackets) in log files that are records of past events. Config
   and state files where a value is functionally required are not
   logs and are not altered.
3. The writer is found and fixed: whichever tool wrote the value
   is patched to record key names, lengths, and presence only, with
   a regression test asserting a run's log contains no vault value,
   identity strings included.
4. The failure and the cleanup are reported to the owner with file
   names and counts - never with the values.

## Standing example

Dec 8, 2026: the US-DS-22 regression found two identity values
(the Home Assistant username and the Wyze email) in desktop
troubleshooting logs. Neither was a secret; both were leaks under
this standard. The owner's confirmation the same evening made the
standard standing, and the cleanup (locate, redact, fix the
writer, re-prove) is the template above.
