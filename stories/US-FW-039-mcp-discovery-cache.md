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

**Tests:** `slack-agents/engine/tests/mcp-discovery-cache.test.js`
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
