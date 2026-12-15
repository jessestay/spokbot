# US-FW-139 — Instance upgrade and rollback: a running instance moves to a new framework version and can come back

**Story:** As a Spokbot operator running a live instance, I want
a defined upgrade path that moves my instance to a new framework
version — migrating my state and config with a verified backup
first — and a rollback that restores the previous version and
state exactly, so that adopting a new framework release never
risks the deployment I already have.

**Difficulty:** 8 points. Sizing rationale: the path crosses
state migration, config precedence (US-FW-001), and the
supervision layer (US-FW-013, US-FW-032), and a wrong rollback
is data loss — the risk, not the code volume, drives the score.

**Acceptance criteria:**

1. Given a running instance on framework version A and a
   released version B, When the operator starts the upgrade,
   Then a verified backup of the instance state dir and config
   is taken before any file changes, and the upgrade aborts
   with the instance untouched if the backup cannot be
   verified.
2. Given state or config written by version A whose format
   changed in version B, When the upgrade runs, Then each
   changed format is migrated by a named migration step, and a
   format with no migration step stops the upgrade with that
   format named — never a silent partial migration.
3. Given a completed upgrade, When the kernel boots, Then it
   resolves the instance exactly as US-FW-001 specifies (env
   override, then instance `config/`, then framework default)
   and the supervision layer reports the new version, so the
   operator can prove which version is running from the
   system's own surfaces.
4. Given a completed upgrade, When the operator invokes
   rollback, Then the previous framework version and the
   pre-upgrade state and config are restored from the verified
   backup, the kernel boots on the restored state, and the
   rollback is reported with the restored version named.
5. Given an upgrade that fails partway, When the failure is
   detected, Then the instance is left either fully on version
   A or fully on version B — never a mix — and the failure,
   the step that failed, and the state of the backup are
   reported to the operator.
6. Given the framework tree, When it is scanned, Then it
   contains an upgrade/rollback implementation module and its
   automated suite; their absence is a visible backlog state,
   not an implied capability.

**Tests:** Rollout harness (Dec 15, 2026): `tests/harness/US-FW-139.test-harness.mjs` — criterion-evidence checks over the artifacts named in this story; run `node --test tests/harness/US-FW-139.test-harness.mjs`. RED by design until the upgrade module lands: as of Dec 15, 2026 no upgrade/rollback module exists in the tree (the migration that does exist, US-FW-095's identifier rename, is a one-off code migration, not an instance upgrade path).

**Background:** Authored Dec 15, 2026 in the story-completeness
rollout (Captain's Log card 2285). The lifecycle walk found
install (US-FW-005), instance resolution (US-FW-001), rename
migration (US-FW-095), and operator-side backup discipline for
the owner's sites (US-FW-124) — but no story owned upgrading a
live instance between framework versions or rolling one back.
For an open-source framework whose whole model is "your
instance, your data," that path is core scope, and it was
missing. This story is backlog, not built work.

## Tracking

- GitHub: `stories/US-FW-139-instance-upgrade-rollback.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the harness cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`). This story was authored under rollout task 2285.
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; authored under rollout card 2285.
