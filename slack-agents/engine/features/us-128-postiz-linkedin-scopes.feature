Feature: The Postiz build Spokbot ships connects LinkedIn personal profiles with self-serve scopes only (US-128)
  As a Spokbot operator connecting my LinkedIn personal profile
  through the bundled Postiz tooling, I want the
  personal-profile provider to request only the scopes a
  standard self-serve LinkedIn app can grant, so that the
  connection completes with my own LinkedIn app instead of
  dying on an unauthorized_scope_error.
  (Acceptance is by the patch's own spec in the Postiz tree —
  libraries/nestjs-libraries/src/integrations/social/linkedin.provider.spec.ts;
  live acceptance: the Gate 4 connect flow reaching LinkedIn's
  authorization screen with no scope error. No acceptance suite
  lives in this tree for this story — recorded in
  stories/COVERAGE-MAP.md, Dec 15, 2026.)

  Scenario: The personal provider asks only for the self-serve scopes
    Given a LinkedIn app with only the self-serve products
      enabled (Sign In with LinkedIn using OpenID Connect +
      Share on LinkedIn)
    When the personal-profile connect flow builds its
      authorization URL
    Then the requested scopes are exactly
      "openid profile w_member_social" and LinkedIn returns no
      unauthorized_scope_error

  Scenario: A self-serve token is accepted and the channel is created
    Given a token issued with only the self-serve scopes
    When the provider validates it
    Then checkScopes accepts it and the personal channel is
      created — never silently discarded for missing
      organization scopes

  Scenario: The Page provider keeps the full scope set
    Given the LinkedIn Page provider
    When it builds its authorization URL
    Then it still requests the full scope set including the
      organization scopes — the patch narrows the personal
      provider only

  Scenario: The patched build is the one that ships
    Given the Postiz build bundled with Spokbot
    When its LinkedIn providers are inspected
    Then the personal provider carries the patched scope set,
      and the patch stands submitted upstream as a minimal
      personal-provider change
