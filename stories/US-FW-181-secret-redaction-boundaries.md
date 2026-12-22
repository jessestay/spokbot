# US-FW-181 — Secrets are redacted at every boundary a value can cross: payloads, receipts, logs, and the board

**Story:** As a Spokbot owner, I want every value that crosses a trust boundary in the crew's machinery — into a model payload, a receipt, a log line, a board or ticket write, or an outbound message — scanned for secrets and redacted before it crosses, so that a token or password the crew legitimately touched can never leak into another agent's context, a stored record, or a public surface.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-236-secret-redaction.feature` (BDD) and `slack-agents/engine/tests/secret-redaction.test.js` (jest, SR-a..SR-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/secretRedaction.js` lands and the boundary call sites use it. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-181.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-181.test-harness.mjs`.

- `redactSecrets(value, { knownSecrets })` returns the value with secret-shaped spans (API keys, bearer tokens, passwords in URLs or assignments, private-key blocks, and any exact value from the instance's known-secrets set) replaced by a named placeholder (`[redacted:api-key]`, `[redacted:known-secret]`) that carries the KIND of secret, never any part of its value.
- Redaction applies recursively to strings inside objects and arrays — the shapes receipts and payloads actually take — and never throws on odd input.
- `scanForSecrets(value, { knownSecrets })` is the detection-only form, returning the kinds found, for call sites that must refuse rather than redact (US-FW-183's egress check).
- A redaction event logs the boundary, the kind, and the run — never the value, and never enough of the value to reconstruct it (no prefixes or suffixes).

**Background:** The crew legitimately touches secrets: MCP server headers expand from environment variables (US-FW-069), tokens are refreshed by engine scripts (`engine/mcp-token-refresher.js`, `engine/slackToken.js`), and tool results come back carrying whatever the tool printed. Read from the live tree, Dec 22, 2026: `utils/anthropic.js` copies tool results into model payloads (sliced, not scanned); receipts summarize tool arguments (`engine/receipts.js`, and US-FW-162's read-back of object args); run text flows into logs, standups, Vikunja tasks, and board cards; and a secret printed by one tool can ride a leg's result into the parent's payload and from there into a stored record — each hop a copy further from the vault. Jesse's credential architecture (approved Dec 15, 2026) already rules that agents never HOLD passwords and secrets live in the browser store or the OS vault, fetched by name at the moment of use; but nothing stops a secret VALUE that surfaces in tool output from being copied onward by the machinery itself. Secret scanning has existed only as an ad hoc, after-the-fact exercise (the build tree carries a `gitleaks-reports/` directory from a manual pass). This story makes redaction a property of the boundaries, not of anyone's memory. US-FW-122's credential-proof rule governs whether a stored credential is believed; this story governs where credential values may travel.

**Acceptance criteria:**

1. Given a tool result containing an API-key-shaped value, When the result is placed into a model payload, Then the payload carries the redaction placeholder in its place and the key's value appears nowhere in the payload.
2. Given a tool call whose arguments contain a configured secret value, When the call's receipt is written, Then the receipt records the argument with the value redacted, and the receipt remains useful (tool, target, and outcome still named).
3. Given a run whose working text contains a secret value, When log lines, standup text, or board/ticket writes are produced from that text, Then every copy is redacted before it is stored or posted.
4. Given a secret that appears inside a leg's result, When the result is assembled into the parent's context, Then the parent receives the redacted form — a secret cannot cross an agent boundary in clear text.
5. Given ordinary working content with no secret-shaped spans, When redaction runs, Then the content is unchanged — redaction does not mangle normal text, code, or URLs that carry no credentials.
6. Given a URL with credentials embedded in it, When the URL crosses any boundary, Then the credential portion is redacted while the rest of the URL remains readable.
7. Given a redaction event, When it is logged, Then the log names the boundary and the secret kind only — no character of the value, and no reversible encoding of it, is recorded.

**Definition of Success:** No secret value — shaped like one or configured as one — survives a crossing into a model payload, receipt, log, board record, or outbound message; every crossing is scanned, redactions are placeholders that name the kind, and detection events never themselves leak.

## Scope guard

This story redacts values in motion and at rest in records; it does not change where secrets are stored (the Dec 15, 2026 credential architecture), how they are fetched (by name, at use), or whether a credential change is believed (US-FW-122).

## Tracking

- GitHub: `stories/US-FW-181-secret-redaction-boundaries.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3078, "US-FW-181 — Secret redaction at every boundary: payloads, receipts, logs, board" (Captain's Log project 45).
- Captain's Log: card 3078 (project 45) — the same Vikunja record is the board card.
