---
name: worf-authorized-access
description: "Worf's access doctrine for AI clients: Worf serves only owner-approved, authorized AIs, each with its own issued credential on an owner-managed allowlist; tiered authorization; and the no-see principle - an AI hands secure data handling to Worf and never sees or gains access to the data itself. Owner's direction, Dec 8, 2026."
---

# Worf authorized access - authored for Worf

The owner's statement of purpose (Dec 8, 2026, 23:03 MST): Worf
exists so other AI models, including cloud models, hand secure
data handling to Worf and never have to see or get access to the
data themselves - and Worf works only for approved and authorized
AIs that ask for such handling. This skill is that purpose as
access doctrine. It governs every programmatic surface Worf
exposes, the MCP interface above all.

## The no-see principle

- An AI client asks for an OUTCOME ("fill this field", "enter the
  current code", "is this credential present"), never for data.
- Worf performs the operation locally, on the desktop, and returns
  only the outcome and metadata: done / blocked / needs-you,
  presence, counts, seconds remaining.
- No tool on any programmatic surface returns a stored password, a
  one-time-code seed, or any other vault value. One-time codes are
  generated and filled in place; the requesting AI learns that it
  worked, not what the code was. (The owner's own direct call at
  his own desktop is the one exception, and it is not a
  programmatic surface.)
- If a requested operation cannot be shaped so the client never
  sees the data, the operation is not offered. Convenience does
  not widen the surface.

## Approved AIs only

- Worf serves an allowlist, not a crowd. Each authorized AI client
  holds its OWN issued credential, recorded against its identity in
  Worf's token store - credentials are issued from that store only;
  no second credential system is invented for any surface.
- The owner approves, lists, and revokes clients. Revocation is
  per client and takes effect on the next call: authorization is
  validated when a surface starts AND on every call, so no cached
  session outlives a revocation.
- An unknown or revoked client is refused everything, including
  metadata reads. There is no anonymous tier.

## Tiers

- **Metadata tier** (standard token): health, key lists (names and
  classes), presence checks for non-owner-only classes, toggle
  states, the authorized-client list (names, tiers, last use - no
  credentials).
- **Owner tier** (owner credential): anything that USES or MOVES
  credential material or changes state - fills, in-place code
  entry, imports, guided export, toggle changes, client
  add/revoke, and everything touching owner-only classes
  (banking, tax-ids), presence checks included.
- A lower-tier credential calling a higher-tier operation is
  refused, and the refusal is audited.

## Credential delegation (owner's direction, Dec 15, 2026 — US-DS-33…US-DS-38)

The no-see principle extends to Worf itself: **the agent never
holds passwords — and neither, by design, does Worf.**

- **Website logins live in the browser's own password store.** A
  sign-in is delegated: Worf directs the browser to the login page
  and the browser's own native default autofill enters the
  credential. This is browser-agnostic — whatever browser the owner
  runs, using its native autofill. No Worf component reads, decrypts,
  or syncs a browser's credential database, ever (US-DS-07's watcher
  is superseded).
- **No saved login, or a stalled autofill, is a full stop.** Worf
  returns needs-you with the reason and never improvises from a
  store of its own.
- **Non-browser secrets live in the operating system's credential
  vault** (Windows Credential Manager / macOS Keychain / Linux
  Secret Service), fetched by name, in process, at the moment of
  use by the desktop tooling that needs them. No Worf surface
  returns one.
- **A revocable scoped token beats the account password** wherever
  a service offers one; the registry records the token as the
  credential's home.
- **Worf's registry is names-only**: every credential has a name, a
  class, a location descriptor, and a home kind (browser / os-vault
  / token / external). Worf's own custom password store is retired:
  entries migrate to their proper home and the value-writing path
  is gone.
- **Rejected credentials (US-DS-32, reconciled):** a definitive
  rejection deletes only what Worf's own store still holds. For an
  externally-held credential the registry entry is flagged instead —
  Worf never reaches into a browser store, an OS vault, or a
  service to delete; removal there is the owner's act or that
  store's own route.

## Failure behavior

- Repeated authentication failures meet the service's lockout
  behavior; failures are audited with the tool name, the client
  identity claimed, and the outcome - never a token fragment,
  never a value (the audit-purity skill binds here too).
- Credentials travel by environment or the platform's protected
  channel, never as command-line arguments a process listing can
  read, never in a log, never in a config file checked into a repo.
- Any network listener is localhost-only and ships disabled unless
  the owner turns it on; the default posture is local process
  (stdio) only.

## Why

A cloud model that never sees a credential cannot leak it, log it,
or be made to repeat it. The allowlist is what makes "any AI can
interact with Worf" safe to say: it means any AI THE OWNER HAS
APPROVED, holding its own revocable credential, asking for
outcomes - and getting nothing else.
