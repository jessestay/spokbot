# US-FW-048 — The Postiz build Spokbot ships connects LinkedIn personal profiles with self-serve scopes only

**Story:** As a Spokbot operator connecting my LinkedIn
personal profile through the bundled Postiz tooling, I want
the personal-profile provider to request only the scopes a
standard self-serve LinkedIn app can grant — `openid`,
`profile`, and `w_member_social` — so that the connection
actually completes with my own LinkedIn app, instead of
dying on an `unauthorized_scope_error` for organization
scopes my app can never be granted.

**Difficulty:** 2 points.

**Tests:** TDD lives with the patch, tests-first, in the
Postiz tree: `libraries/nestjs-libraries/src/integrations/social/linkedin.provider.spec.ts`
(jest, in ~/workspace/postiz-linkedin-patch/postiz-app while
the patch is in flight; upstream PR to gitroomhq/postiz-app).
It pins: the personal provider's scope set is exactly the
self-serve three; no organization or deprecated scope is
requested; the generated authorization URL asks only for the
self-serve set; a token carrying only the self-serve scopes
passes `checkScopes`; and the Page provider keeps the full
scope set, organization scopes included. BDD:
`slack-agents/engine/features/us-128-postiz-linkedin-scopes.feature`.
Spokbot-side acceptance is the Gate 4 live roster standard:
with the patched build deployed, the connect flow for a
personal profile reaches LinkedIn's authorization screen
with no scope error (the final Allow is the operator's).

**Background:** Jesse's LinkedIn app "Stay N Alive
Publisher" has only the self-serve products enabled (Sign
In with LinkedIn using OpenID Connect + Share on LinkedIn).
Stock Postiz v2.26.0's personal provider requests seven
scopes — the self-serve three plus `r_basicprofile`
(deprecated) and three organization scopes that require
LinkedIn's review-gated Community Management API product,
which cannot even coexist with the self-serve products on
one app. LinkedIn answers `unauthorized_scope_error`, and
Postiz silently discards the channel. Jesse's direction,
Nov 28, 2026: patch the personal provider, submit the patch
upstream to the Postiz source, and the patched version is
what ships with Spokbot's Postiz tool. The patch was built
tests-first under the Nov 20 rule: the spec above was
authored from this contract before the provider change, and
the provider now requests exactly the self-serve three with
the Page provider's full set untouched. Known second
landmine, out of scope here: the avatar CDN 403 bug
(upstream issue #972) may surface at connect time and gets
its own story if it does.

**Acceptance criteria:**

1. Given a LinkedIn app with only the self-serve products
   enabled, When the personal-profile connect flow builds
   its authorization URL, Then the requested scopes are
   exactly `openid profile w_member_social` and LinkedIn
   returns no `unauthorized_scope_error`.
2. Given a token issued with only the self-serve scopes,
   When the provider validates it, Then `checkScopes`
   accepts it and the personal channel is created — never
   silently discarded for missing organization scopes.
3. Given the LinkedIn Page provider, When it builds its
   authorization URL, Then it still requests the full scope
   set including the organization scopes — the patch narrows
   the personal provider only.
4. Given the Postiz build that ships with Spokbot, When its
   LinkedIn providers are inspected, Then the personal
   provider carries the patched scope set — the patched
   build, not stock, is the one that ships.
5. Given the upstream Postiz project, When the patch is
   submitted, Then it lands as a minimal personal-provider
   change referencing the earlier closed-unmerged attempt
   (PR #1215), so self-hosted operators beyond Spokbot get
   the same fix.
