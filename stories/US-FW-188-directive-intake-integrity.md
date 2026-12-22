# US-FW-188 — Directive intake records are signed and local state is locked down: a forged record is not a directive

**Story:** As a Spokbot operator, I want the engine's file-backed directive intake and its local handshake secrets protected by integrity and permission controls — intake records signed by the poller and verified by the engine, state directories restricted to the engine's own user, handshake tokens permission-locked and rotated — so that nothing that can write a file on the machine can mint a directive the crew will execute.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-243-directive-intake-integrity.feature` (BDD) and `slack-agents/engine/tests/directive-intake-integrity.test.js` (jest, DI-a..DI-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned signing and permission checks land in the intake path. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-188.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-188.test-harness.mjs`.

- `signIntakeRecord(record, key)` returns the record with an integrity value computed over its canonical form; `verifyIntakeRecord(record, key)` returns true only for a record signed with the engine's intake key and unaltered since signing.
- The engine's dispatch loop verifies every record before dispatch: an unsigned, wrongly signed, or altered record is rejected, quarantined (moved aside, never deleted silently), and logged as an intake-integrity event; it is never executed and never retried as a directive.
- The intake key lives with the engine's other secrets (environment or vault, per the Dec 15, 2026 credential architecture) — never in the intake directory, never in a record, never in a log.
- `checkStateDirPermissions(dir)` reports the state and intake directories' modes; the engine refuses to run intake from a directory writable by anyone other than the engine's own user, and says so loudly at start.

**Background:** Read from the live code, Dec 22, 2026: `engine/directiveIntake.js`'s own header describes the topology — the poller writes one JSON record per accepted directive into a file-backed intake directory; the engine's dispatch loop picks records up and runs them as Hatchet workflow directives; and the embedded workflow engine's token is held in a handshake file under the system temp directory. Every layer of that is a plain file. Slack-side intake can be perfectly verified (US-FW-178) and it changes nothing here: any process, script, or compromised tool running as any user who can write the intake directory can drop in a well-formed record and have it executed with full directive authority — no Slack message, no header, no human anywhere in the loop. The same applies, mutatis mutandis, to a readable handshake token: whoever holds it can talk to the workflow engine as the engine. No existing story covers the integrity of this surface: US-FW-022 covers state and locking for correctness (concurrent writers), not authenticity (hostile writers). On a self-hosted box that also runs the crew's shell tools, "local file" is not a trust boundary — this story makes it one.

**Acceptance criteria:**

1. Given a directive record written and signed by the poller, When the engine's dispatch loop picks it up, Then verification passes and the directive dispatches exactly as today.
2. Given a record placed in the intake directory without a valid signature (hand-written, copied, or produced by another process), When the dispatch loop reaches it, Then the record is rejected and quarantined, an intake-integrity event is logged, and nothing in the record is executed.
3. Given a signed record whose contents were altered after signing (a changed role, a changed instruction), When the dispatch loop verifies it, Then verification fails and the record is rejected and quarantined on the same terms as criterion 2.
4. Given the workflow handshake token file, When the engine starts, Then the file is created with owner-only permissions (no group or world read), is rotated per engine start, and its value never appears in any log, record, or payload.
5. Given the state and intake directories, When the engine starts, Then their permissions are checked; a directory writable by other users blocks intake with a loud operator-facing error rather than a silent run.
6. Given a quarantined record, When the operator reviews intake-integrity events, Then the events name the record, the failure (unsigned, bad signature, altered), and the time — enough to investigate without the record ever having executed.
7. Given the intake key, When any component logs, records, or reports its work, Then the key itself never appears in the output; components reference it by name only, per the names-only registry rule of the credential architecture.

**Definition of Success:** Only poller-signed, unaltered records dispatch as directives; forged or altered records are quarantined and logged unexecuted; the workflow handshake token is owner-only and rotated; state directories are permission-checked at start; and the intake key is never exposed in any record or log.

## Scope guard

This story protects the local intake and state surface's authenticity. It does not change the intake's durability or retry semantics (US-FW-022, US-FW-037), the Slack-side question of who may originate a directive (US-FW-178), or the workflow engine choice — signing and permissions wrap the existing file-backed design rather than replacing it.

## Tracking

- GitHub: `stories/US-FW-188-directive-intake-integrity.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3085, "US-FW-188 — Directive intake and local-state integrity: forged records are rejected" (Captain's Log project 45).
- Captain's Log: card 3085 (project 45) — the same Vikunja record is the board card.
