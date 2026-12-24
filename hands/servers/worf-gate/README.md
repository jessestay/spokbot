# worf-gate — Worf's private-data gate (US-FW-206 / US-FW-207)

Jesse's rule, verbatim (Dec 23, 2026, 20:40 MST), which this server
implements:

> "All private data in Spokbot should go through worf first before
> deciding what to do with it."

## What it is

An MCP server (stdio, the hands pattern) owned by Worf, the crew's
security & privacy officer (US-FW-205). Before any crew component
reads, stores, forwards, publishes, uses, or deletes private data, it
asks the gate for a decision. The gate classifies the data and returns
exactly one decision:

- **allow** — proceed
- **redact** — proceed only after stripping the named fields
- **deny** — do not proceed
- **escalate** — Jesse decides

The gate is **deterministic**: decisions are a pure function of
`policy.json` (requester role × data class × action × destination).
It **never sees values**: callers pass a reference name (for example a
credential's name), never the data itself, and decisions and audit
records carry metadata only.

## Tools

| Tool | Purpose |
|---|---|
| `worf_decide` | The decision. Required: `requesterRole`, `dataRef`, `dataClass`, `action`, `purpose`. Optional: `destination` (internal/external/public), `ownerDirective` (Worf only). |
| `worf_policy` | The policy metadata: classes, owner-only classes, actions, destinations, policy version. |
| `worf_audit_recent` | The newest audit entries (metadata only). |

## The policy in brief

- **Owner-only classes** (`banking`, `tax-ids`, `health`): crew
  requests escalate. Worf may read/store/delete under a flagged owner
  directive; forward and publish escalate even then. A bare claim of
  the owner role also escalates — a claimed role is not proof
  (US-FW-208).
- **Credentials**: use-by-reference and store-reference allow for known
  crew roles; read denies (values stay in their home); forward and
  publish deny for everyone; delete escalates.
- **Private communications**: publish denies; forward out of the crew
  redacts (names, emails, phones, quoted text); internal flows allow.
- **Personal identifiers**: publish and external forward redact;
  internal flows allow.
- **Business-confidential**: publish and external forward escalate;
  internal flows allow.
- **Public**: allows (reason `not_private`) and is still audited.
- Unknown role, class, action, or destination denies. A missing
  purpose denies. `denyAll: true` in the policy denies everything —
  the kill switch, settable only by a reviewed policy edit. Worf
  enforces the policy; he never edits it.

## Fail-closed, in both directions

- **Callers**: use `src/gateClient.js` (hands) or
  `slack-agents/utils/worfGateClient.js` (crew). `gateAllows()` returns
  a proceed signal ONLY on an explicit allow. Unreachable, timed-out,
  malformed, and decision-less answers all return
  `{ decision: 'deny', reason: 'gate_unreachable', failClosed: true }`.
  There is no bypass flag.
- **The gate itself**: every decision is appended to the audit log
  BEFORE it is returned. If the audit cannot be written, the decision
  becomes `deny` with reason `audit_unavailable` — a decision that
  cannot be recorded is not made.

## Audit

Append-only JSONL at `hands/logs/worf-gate-audit.log` (override with
`WORF_GATE_AUDIT_PATH`). Each record: timestamp, claimed requester
role, sanitized reference name, class, action, destination, decision,
reason, owner-directive flag, purpose-present (the purpose TEXT is
never recorded), policy version. A reference that is not name-shaped
is recorded as `[unstructured-ref]`, never echoed.

## Calling it from a hand

```js
const { WorfGateClient } = require('../worf-gate/src/gateClient');
const gate = new WorfGateClient({});
const { proceed, decision } = await gate.gateAllows({
  requesterRole: role, dataRef: 'SOME_REFERENCE', dataClass: 'credentials',
  action: 'use-credential', purpose: 'why this is being used',
  destination: 'internal',
});
if (!proceed) { /* refuse, naming decision.reason */ }
await gate.close();
```

The first wired flow is `hands/servers/postiz-local` (US-FW-207): it
asks for a use-credential decision on `POSTIZ_LOCAL_TOKEN` at startup
and refuses to start without an allow.

## Configuration

| Env | Meaning |
|---|---|
| `WORF_GATE_AUDIT_PATH` | Audit log location (default `hands/logs/worf-gate-audit.log`). |
| `WORF_GATE_POLICY_PATH` | Policy file (default the `policy.json` beside this README). A locator for deployment and tests — the decisions still come from whatever policy it names, and pinning it is tracked in US-FW-209. |
| `WORF_GATE_SERVER_PATH` | Client-side: the gate server entry to spawn (default this server). Same pinning note. |

## Identity caveat (read this)

The gate does NOT authenticate its callers in phase 1: the requester
role is claimed in the request and audited exactly as claimed. The
mitigations and the verified-identity follow-on are US-FW-208; the
coverage/bypass guardrail is US-FW-209. Do not describe this server as
authenticating anyone.

## Tests

```
node --test hands/servers/worf-gate/tests/gateCore.test.js      # US-FW-206 decision matrix + sealed outputs
node --test hands/servers/worf-gate/tests/gateServer.test.js    # US-FW-206 server over stdio
node --test hands/servers/worf-gate/tests/gateIdentity.test.js  # US-FW-208 identity mitigations
node --test hands/servers/worf-gate/tests/gateClient.test.js    # US-FW-207 fail-closed client
```

Stories: `stories/US-FW-206-worf-private-data-gate.md`,
`stories/US-FW-207-gate-client-fail-closed-postiz-wiring.md`,
`stories/US-FW-208-gate-requester-identity.md`.
