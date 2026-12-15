# US-FW-039 — MCP discovery survives process boundaries: a disk cache keyed by grants fingerprint

**Story:** As the operator of a Spokbot instance, I want MCP
server tool discovery cached on disk across processes — keyed
by the agent's granted server set and a fingerprint of the
grants configuration, with a bounded TTL — so that a fresh
poll cycle (a new process every cycle) loads the discovered
tool definitions from cache instead of paying the ~31s
rediscovery cost (and the mcp-remote auth contention that
comes with it) on every cycle, while a grants change, a
corrupt cache file, or TTL expiry still falls back to live
discovery exactly as today.

**Difficulty:** 3 points.

**Acceptance criteria:**

1. Given a cache entry written by an earlier process, When a
   second process (fresh module registry, same cache dir) builds
   tool defs, Then it is served from cache without calling
   `mcpClient.listTools` again.
2. Given the grants file is rewritten, When discovery next runs,
   Then the fingerprint mismatch invalidates the entry and
   forces rediscovery.
3. Given a corrupt cache file, When discovery runs, Then it
   falls back to live discovery and the cache file is rewritten
   validly.
4. Given a failed discovery, When the failure is recorded, Then
   it is cached briefly (the cross-process extension of the
   in-process 60s backoff) and retried after its TTL.
5. Given an expired success entry, When discovery runs, Then the
   entry is rediscovered.
6. Given `MACF_MCP_DISCOVERY_CACHE=off`, When discovery runs,
   Then per-process discovery is restored (the kill switch).

**Tests:** `slack-agents/engine/tests/mcp-discovery-cache.test.js`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-039.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-039.test-harness.mjs`.
(jest) — pins the disk-cache contract for
`slack-agents/utils/mcpTools.js` (`buildMcpToolDefs` /
`discoverServerTools`): a second process (fresh module
registry, same cache dir) is served without calling
`mcpClient.listTools` again; rewriting the grants file
invalidates the entry (fingerprint mismatch forces
rediscovery); a corrupt cache file falls back to discovery
and is rewritten validly; a failed discovery is cached
briefly (the cross-process extension of the in-process 60s
backoff) and retried after its TTL; an expired success entry
is rediscovered; and the `MACF_MCP_DISCOVERY_CACHE=off` kill
switch restores per-process discovery. `mcpClient` is mocked
throughout — no real servers spawn.

**Background:** Phase 3 slice 1 of the soak fix plan
(2026-11-21). Slice 3 measured MCP discovery at ~31s per
fresh process in a clean run — far worse under mcp-remote
auth contention with the production engine's instances — and
the directive poller is a fresh process every cycle, so the
in-process `discoveryCache` never survives to the next cycle.
Every cycle paid the full discovery cost (and its CPU)
before any directive work started. The cache lives in the
resolved state dir (`mcp-discovery/`), one file per server,
written atomically (tmp + rename); every disk error fails
soft — the cache is an optimization, never a dependency.

## Tracking

- GitHub: `stories/US-FW-039-mcp-discovery-cache.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
