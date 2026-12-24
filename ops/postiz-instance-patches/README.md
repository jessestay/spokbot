# Postiz instance patches — the instance-side half of US-FW-204

Canonical in-repo copies of the patches applied to Jesse's self-hosted
Postiz instance (`publisher.staynalive.com`), versioned here because the
Spokbot crew tool that depends on them lives in this repo:

- Story: `stories/US-FW-204-postiz-local-crew-tool.md`
- Tool: `hands/servers/postiz-local/`

**Why `ops/`:** these packages are operations artifacts for a running
instance, not runtime code — they belong beside the tool they support in
the same repo, not inside `hands/` where the crew's servers live.

## Contents

| Package | What it is |
|---|---|
| `connector-schema-compat-2026-12-23/` | Shim that makes the instance's MCP answers match the Postiz cloud relay's current output schemas (fixes the Dec 22, 2026 connector breakage). Includes patch, README with reapply instructions, and the fail-before / pass-after evidence. |
| `local-auth-2026-12-23/` | Our own local authentication for the instance: a self-issued `plt_` bearer token, hash-only server-side, additive to all existing auth. This is what the crew tool authenticates with. Includes patch, README (design, issue/revoke/rotate), and the verification log. |
| `health-checks/` | The connector health checks. `check.py` probes the bundled-connector (relay) route. `check-direct.py` is **deprecated** — the Public API route it checks was rejected by Jesse on Dec 23, 2026; kept as a record only, its header says so. `check-local.py` probes our own local UI-session route and reports **BLOCKED** at the credential seam, honestly, per its header. Live originals: `~/workspace/tools/postiz-connector-health/`. |

## Two homes, one truth (drift control)

The originals in `~/workspace/postiz-patches/` (patches) and
`~/workspace/tools/postiz-connector-health/` (checks) remain the **live
reapply source** on the ops machine. These repo copies are the canonical
versioned record. Every file except the two patch READMEs is a
byte-identical copy; the READMEs differ only by the cross-link banner at
the top of each copy. If you change one home, mirror the change in the
other and update the hashes below.

SHA-256 of the byte-identical files (verified identical in both homes,
Dec 23, 2026):

| File | SHA-256 |
|---|---|
| `connector-schema-compat-2026-12-23/patch.js` | `efcdfad1b3cb9f2ab11c89aae994ee8c474ee098cc1ed951814fac975d598fb7` |
| `connector-schema-compat-2026-12-23/fail-before-2026-12-23.txt` | `bbfd777709876e97384f7731e7699318cffab4bbf3cf39752ca4c8704f3e2c89` |
| `connector-schema-compat-2026-12-23/pass-after-2026-12-23.txt` | `08e191063741e9946d6ceb86c480d224b695de064d2efe397692359c3f68c755` |
| `local-auth-2026-12-23/patch.js` | `63555e6c9b6735c35576063a544633da69f3a1fec96962d9ce669e13a757e6d3` |
| `local-auth-2026-12-23/verification-2026-12-23.txt` | `93c3a09015f037ed426f8b8329d71d93b3444a7af1e949bd14dc07be4deb0b48` |
| `health-checks/check.py` | `93497f8d4dd4f49a4fe2621e13c5e955bf7b4c0f9b786141caa1a89b34a55965` |
| `health-checks/check-direct.py` | `ae77194096408e006a04cfd5f8b0e6c9917ef9e214286223e65c5a95878e1eee` |
| `health-checks/check-local.py` | `878e94fe622da1c7686676a54acacbf92573f459370bc46620a293667fbc8ef7` |
| `health-checks/fail-before-2026-12-23.txt` | `bbfd777709876e97384f7731e7699318cffab4bbf3cf39752ca4c8704f3e2c89` |
| `health-checks/pass-after-2026-12-23.txt` | `08e191063741e9946d6ceb86c480d224b695de064d2efe397692359c3f68c755` |

Drift check: `sha256sum` the file in both homes and compare against this
table. **No credential material lives in either home** — the local-auth
package stores only the token's design and its server-side hash record
location, never a token value.
