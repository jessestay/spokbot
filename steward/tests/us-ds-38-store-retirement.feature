Feature: Worf's custom password store is retired (US-DS-38)
  Every key in Worf's own age-encrypted password store migrates to
  its proper home under the delegation design - browser logins to the
  browser's own store, non-browser secrets to the OS vault, services
  with tokens to a token - and is then removed from Worf's store.
  The value-writing path (set-secret) is removed with the store.
  US-DS-07 (sync by decrypting a browser's password store) is
  superseded: no Worf component reads a browser's credential database
  ever again. US-DS-32's auto-delete is reconciled: it deletes only
  what Worf's own store still holds; externally-held credentials are
  flagged in the registry instead.

  Scenario: A non-browser secret migrates to the OS vault
    Given a Worf-store key registered with home kind os-vault
    When the retirement tool runs for that key on the owner's machine
    Then the value is written to the OS vault under the key's name
    And OS-vault presence for the name is verified before anything is removed
    And the key is removed from Worf's store
    And the receipts name the key and the outcome only, never the value

  Scenario: Migration refuses an unregistered target
    Given a Worf-store key with no registry entry or no home kind
    When the retirement tool runs for that key
    Then it refuses with reason no_registered_home
    And the key stays in Worf's store untouched

  Scenario: A browser login's migration is an interactive step, named as such
    Given a Worf-store key registered with home kind browser
    When the retirement tool runs for that key
    Then it refuses with reason interactive_step_required
    And the key stays in Worf's store until the browser holds the login and the owner confirms

  Scenario: A definitive rejection of an externally-held credential flags, never deletes
    Given a registered credential whose home is the browser
    When an owner-tier caller reports a definitive rejection for it
    Then the registry entry is flagged with the rejection class and time
    And the receipt reports flagged
    And Worf issues no deletion into the browser's store

  Scenario: A definitive rejection of a store-held key still deletes
    Given a key still held in Worf's own store during the retirement window
    When an owner-tier caller reports a definitive rejection for it
    Then US-DS-32 applies: the key is deleted and the deletion audit-logged

  Scenario: An ambiguous rejection never deletes and never flags
    Given any registered credential
    When a rejection report carries an ambiguous class
    Then the credential is kept, no flag is set, and the ambiguity is audit-logged
