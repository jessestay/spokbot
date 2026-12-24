# Postiz local-auth patch — Dec 23, 2026

> **Canonical copy — Spokbot repo (US-FW-204).** This patch package is versioned here as the instance-side half of the Spokbot crew's local Postiz integration: story `stories/US-FW-204-postiz-local-crew-tool.md`, tool `hands/servers/postiz-local/`. The live reapply source remains `~/workspace/postiz-patches/` on the ops machine. SHA-256 hashes for drift-checking the two copies are recorded in `ops/postiz-instance-patches/README.md`.

**What this is, in plain words.** Jesse's Postiz (publisher.staynalive.com)
is his own self-hosted instance, but every programmatic way in still leaned
on Postiz-the-company: the bundled Muse connector transits Postiz's cloud
MCP relay, and the direct MCP route wanted the instance's Public API key,
which Jesse rejected ("doesnt need their api"). This patch gives the
instance **our own local authentication**: a self-issued bearer token that
the instance itself checks, so Jesse's own tooling (the Spokbot crew's
Postiz tool) can talk straight to his server. No relay, no Public API, no
session cookie.

Approved by Jesse in the main chat, Dec 23, 2026 ("Patch our instance with
our own local auth").

**Design (from the instance's source, before any code was touched).**

- The instance has exactly **one user** (Jesse) and **one organization**
  (Stay N Alive) — verified by direct database read. The token's scope is
  that account and nothing else.
- The token is any string starting with **`plt_`**. Only `plt_`-prefixed
  values enter the new code path; every other credential (web login
  sessions, the org API key, OAuth `pos_` tokens) flows through the
  original code **unchanged**.
- The plaintext token was generated on the server with Node's CSPRNG
  (`crypto.randomBytes(32)`). The server stores **only its SHA-256 hash**,
  in `/config/local-auth.json` (the container's persistent config volume,
  file mode 600), alongside the user and org IDs it acts for.
- Verification is **constant-time** (`crypto.timingSafeEqual` on the
  SHA-256 digests) and the record file is re-read on every check, so
  revocation takes effect as fast as the file changes.
- Two doors accept it, both patched additively:
  - **REST API** (`AuthMiddleware`): a valid local token is exchanged for
    the instance's standard session JWT for Jesse's user
    (`AuthService.signJWT`), after which the original middleware flow runs
    exactly as before — user re-resolved from the database, activation
    checked, org selected by the instance's own logic.
  - **MCP endpoint** (`start.mcp` `resolveAuth`, used by `/api/mcp` and
    the OAuth-protected MCP paths): a valid local token resolves Jesse's
    organization directly, alongside the existing OAuth and API-key
    resolutions.

**Files patched** (compiled JS in the backend dist tree + the TS source in
the container; originals backed up in-container as `*.bak-20261223`):

- `apps/backend/dist/apps/backend/src/services/auth/auth.middleware.js`
- `apps/backend/dist/libraries/nestjs-libraries/src/chat/start.mcp.js`
- `apps/backend/src/services/auth/auth.middleware.ts`
- `libraries/nestjs-libraries/src/chat/start.mcp.ts`
- new: `libraries/helpers/src/auth/local-auth.ts` (the TS helper the two
  source patches import; the compiled patch inlines the same logic because
  the dist trees are prebuilt)

**Where the token value lives.** Only two places: (1) the Secure Vault, via
the registered `custom.postiz-local` API credential (Bearer header, host
publisher.staynalive.com) — Jesse enters it once on the secure capture page;
(2) a transient staging file on the server, `/home/ubuntu/postiz-local-token.txt`
(mode 600, Jesse's own server), which exists so he can copy it into that
page — **delete it once the vault copy is saved** (and once the Spokbot
crew tool's own secret store has taken it). The token value is never
printed in chat, docs, or logs.

**Verification (Dec 23, 2026 — full log in `verification-2026-12-23.txt`).**

- REST `GET /api/integrations/list`: **200** with the local token,
  **401** with no credential, **401** with a wrong `plt_` token.
- Original session path untouched: a freshly minted standard JWT answers
  **200** on the same route; the login endpoint answers its normal
  validation error to a wrong password. (A credentialed re-login was not
  run — the password lives only in Jesse's vault.)
- Bundled-connector health check (`~/workspace/tools/postiz-connector-health/check.py`):
  **PASS** — the relay + schema-shim route is unharmed.
- MCP round-trip with **only** the local token: initialize OK, 21 tools,
  draft created on the Bluesky channel (`cmy104urs0000ob75zakwv3c0`),
  read back as DRAFT, deleted, confirmed gone.

**Revoke / rotate.**

- Revoke now: `docker exec postiz rm /config/local-auth.json && docker restart postiz`
  (every `plt_` token stops working immediately; nothing else is affected).
- Rotate: generate a fresh token the same way (CSPRNG, store only the new
  SHA-256 hash in `/config/local-auth.json`, keep `userId`/`orgId`), then
  replace the credential in the `custom.postiz-local` connection and in
  the Spokbot crew tool's secret store.

**Durability limits — read this.** Like the schema-compat shim, this patch
lives in the running container's filesystem and the TS source tree: it
survives `docker restart` but **dies on an image rebuild/recreate**. The
hash record is on the persistent `/config` volume and **does** survive a
rebuild — only the code patch needs reapplying:

```
docker cp patch.js postiz:/tmp/patch.js
docker exec postiz node /tmp/patch.js
docker restart postiz
```

(If `/config/local-auth.json` is gone too, the token must be re-issued —
see Revoke / rotate.) A full upstream Postiz upgrade would overwrite the
patched files; the patch's exact-match assertions fail loudly rather than
half-applying, and the TS source changes show what to re-port.

**Escape note.** This patch deliberately does NOT weaken anything that
already existed: no existing check was edited, bypassed, or reordered —
the `plt_` branch sits before the original flow and only ever *adds* an
acceptance path for a credential only Jesse's server can mint. If a future
reader finds the middleware accepting something else, that did not come
from this patch.

Related: schema-compat shim (`~/workspace/postiz-patches/connector-schema-compat-2026-12-23/`),
Captain's Log card 3220, retired Public-API route
(`~/workspace/custom-connectors/custom.postiz-local/RETIRED.md`).
