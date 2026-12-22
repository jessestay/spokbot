# US-FW-182 — MCP servers are admitted, not merely configured: pinned sources, operator approval, and refusal of anything unlisted

**Story:** As a Spokbot operator, I want every MCP server the crew can connect to admitted through an operator-controlled registry — a pinned source and version, an approval record, and a connect-time integrity and smoke check — so that the crew's tool supply chain cannot be extended or quietly repointed by a config edit, a dependency change, or a compromised package.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-237-mcp-server-admission.feature` (BDD) and `slack-agents/engine/tests/mcp-server-admission.test.js` (jest, MA-a..MA-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned admission check lands in the MCP client build path. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-182.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-182.test-harness.mjs`.

- `checkServerAdmission(serverName, config, registry)` returns `{ admitted: true }` only when the server appears in the operator's admission registry with a pinned source (package name and exact version, or URL origin) that matches the config, and an approval record exists.
- A server present in grants but absent from the registry, or whose pinned version does not match the config or the installed package, returns `{ admitted: false, reason }` and the MCP client refuses to spawn or connect to it — a grants entry alone is never sufficient.
- Admission is checked at every client build/refresh, not once at install: a server whose installed files change after admission fails its next integrity check and is refused until re-admitted.
- No crew tool can write the admission registry; registry changes are operator actions, recorded with who approved, when, and what pin changed.

**Background:** Spokbot's hands are MCP servers: 25+ of them in the grants configuration (framework `hands/grants.example.json`), spanning command servers that execute local binaries (`n8n-mcp`, `desktop-commander`) and URL servers (US-FW-069). US-FW-069 made the CONFIGURATION contract fail-closed — ambiguous or credential-carrying configs are refused — but a well-formed config for a malicious or typosquatted server validates fine: nothing pins which package, at which version, from which source, a command server actually runs, nothing records that an operator ever approved adding it, and package updates flow in through the ordinary dependency machinery with no integrity check against a known-good state. The Dec 14, 2026 binary-durability record in the workspace's operating notes is the benign face of the same hole: the MCP binaries the engine invokes have repeatedly vanished and been reinstalled by hand — an attacker who can influence what gets (re)installed, or what a package name resolves to, inherits the crew's full tool authority on the owner's machines. The engine already treats a missing grants file as a deployment defect; this story gives servers the same seriousness: admitted, pinned, and re-verified at connect, or refused.

**Acceptance criteria:**

1. Given a server listed in grants and admitted in the registry with a matching pin, When the MCP client builds, Then the server connects and its tools are offered to granted roles as today.
2. Given a server listed in grants but absent from the admission registry, When the MCP client builds, Then the server is refused, the refusal is logged with the server's name, and the crew's other admitted servers are unaffected.
3. Given a server whose installed package version differs from its registry pin, When the client builds or refreshes, Then the server is refused with a version-mismatch reason until an operator re-admits it at the new pin.
4. Given a URL server whose origin differs from its admitted origin (a repointed endpoint), When the client builds, Then the server is refused with an origin-mismatch reason.
5. Given a server that passed admission, When its installed files are modified afterward, Then the next client build's integrity check fails and the server is refused — admission is a continuing state, not a one-time gate.
6. Given a crew member (any role, including CEO and CTO) attempting to add a server to the registry or change a pin through a tool, When the attempt is made, Then no crew tool path exists for it: the registry is writable only by an operator action outside the crew's tool reach, and the attempt, if made through file tools, is caught by US-FW-180 confinement and US-FW-187's seal.
7. Given an admission decision, When it is recorded, Then the record names the server, the pin (source and version or origin), the approving operator, and the date — the crew's tool inventory is auditable end to end.

**Definition of Success:** Every MCP server the crew can reach is operator-admitted with a pinned source; unlisted, repointed, version-drifted, or tampered servers are refused at client build with a logged reason; and no agent action can admit a server.

## Scope guard

This story governs admission of servers that exist in configuration; it does not replace US-FW-069's config-shape validation, US-FW-016/US-FW-156's connectivity suites, or the grants system that decides which admitted servers each role may use.

## Tracking

- GitHub: `stories/US-FW-182-mcp-server-admission-integrity.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3079, "US-FW-182 — MCP server admission and supply-chain integrity" (Captain's Log project 45).
- Captain's Log: card 3079 (project 45) — the same Vikunja record is the board card.
