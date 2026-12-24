# Postiz connector schema-compat shim — Dec 23, 2026

> **Canonical copy — Spokbot repo (US-FW-204).** This patch package is versioned here as the instance-side half of the Spokbot crew's local Postiz integration: story `stories/US-FW-204-postiz-local-crew-tool.md`, tool `hands/servers/postiz-local/`. The live reapply source remains `~/workspace/postiz-patches/` on the ops machine. SHA-256 hashes for drift-checking the two copies are recorded in `ops/postiz-instance-patches/README.md`.

**Problem.** Every Muse Postiz-connector call that returns a list failed from
Dec 22, 2026 with: "Your Postiz instance answered integrationList in a format
this connection does not know, update the instance to the latest Postiz
version" (same for postsListTool). Work was routed around the connector
(web UI, direct public API) for a day before a fix was dispatched.

**Root cause (proven, not suspected).** The connector does not talk to
publisher.staynalive.com directly. It connects to Postiz's cloud MCP relay,
which forwards each call to the instance's own MCP endpoint
(https://publisher.staynalive.com/api/mcp) and then **validates the
instance's answer against the cloud's current output schema** for that tool
(see `mcp.relay.service.ts` in the Postiz source: `tool.outputSchema
['~standard'].validate(output)` → the exact error string above).

Upstream Postiz added REQUIRED output fields after this instance was built
(Nov 30, 2026, image `postiz-app:queue-guardrail-20261130`):

- `integrationList` items: **+ `reconnectSuggested`** (boolean, required)
- `postsListTool` items: **+ `note`** (string|null, required),
  **+ `integrationPicture`** (string|null, required)
- `postsListTool` output: **+ `total`, `page`, `limit`, `hasMore`** (required)

The instance's tools never emitted them, so validation failed on every call.
Direct reads proved the instance itself was healthy: its public API returned
all 9 integrations, and a direct MCP call returned clean, schema-conformant
answers — against the OLD schema. The Dec 22 "media uploads 404" symptom does
not reproduce through the connector: `uploadFromUrlTool` passes (its schema
never drifted).

**Fix.** `patch.js` shims the instance's MCP tool layer to emit the new
fields with safe values and declares them in the instance's own output
schemas (the MCP framework strips non-schema fields, so both halves are
required):

- `reconnectSuggested: false` (it only drives a "reconnect for new features"
  hint in the calendar)
- `note: null`, `integrationPicture: <the channel's picture or null>`
- `total`/`limit` = the full unpaginated count this version returns,
  `page: 0`, `hasMore: false`

Applied to the compiled JS in both app trees (backend + orchestrator dist)
and to the TS source in the container. Originals backed up in-container as
`*.bak-20261223`. Container restarted; verified healthy.

**Verification (live round-trip through the fixed connector).**

- Health check `~/workspace/tools/postiz-connector-health/check.py`:
  FAIL before (integrationList, postsListTool) → PASS after (all 7 probes,
  incl. an upload probe). Logs: `fail-before-2026-12-23.txt`,
  `pass-after-2026-12-23.txt` in this folder.
- Draft post `cmy0yr5hn0001ob8f6ieo8302` created on the Bluesky channel via
  `integrationSchedulePostTool` (type draft — never public), read back via
  `postsListTool` (state DRAFT, new fields present), deleted via
  `deletePostTool`, and confirmed absent on re-list.

**Durability limits — read this.** The patch lives in the running container's
filesystem. It survives `docker restart` but NOT an image rebuild/recreate.
Reapply after any rebuild:

```
docker cp patch.js postiz:/tmp/patch.js
docker exec postiz node /tmp/patch.js
docker restart postiz
```

The permanent cure is upgrading the instance to current upstream Postiz,
which emits these fields natively (and will keep moving — this drift class
can recur whenever upstream adds a required field). The upgrade is a
server-software change on Jesse's instance and was NOT done unilaterally;
it is his call. The health check above catches a recurrence: run it after
any Postiz cloud-side change is suspected, or wire it into the diary
publish path / a schedule.

**Escape analysis.** The defect was reported Dec 22 and then routed around
for ~24h with no fix dispatched, no Captain's Log card, and no ledger row —
the workaround became the plan. Gap: no rule forced a "broken tool" report
to become a tracked fix. Lock-in: the health check (fails on this breakage
class) plus Captain's Log card 3220 and the owed-work ledger row dated
Dec 23, 2026.
