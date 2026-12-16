Feature: Every credential has a name and a recorded home (US-DS-37)
  US-DS-18 gave Worf metadata-only registration. This story makes the
  home structured: every registered credential records a home kind -
  browser, os-vault, token, external, or (legacy, retiring)
  worf-store - and registration without a valid home kind is refused.

  Scenario: Registration records the home kind
    Given an owner registers a credential with home kind browser
    When the entry is read back through list_inventory
    Then the entry shows the key, its class, its location descriptor, and home kind browser
    And the entry starts UNVERIFIED as US-DS-18 requires

  Scenario: An unknown home kind is refused
    Given a registration naming a home kind outside the known set
    When it is submitted
    Then it is blocked with reason invalid_location_kind
    And nothing is stored

  Scenario: A legacy entry without a home kind still reads back
    Given an entry registered before home kinds existed
    When it is read back
    Then it reports home kind external
    And no value-like field is accepted onto it, exactly as US-DS-18 requires

  Scenario: A rejection flag lives on the entry
    Given a registered externally-held credential
    When a definitive rejection is reported for it
    Then the entry carries the flag, the rejection class, and the time
    And the flag clears only by the owner's act
