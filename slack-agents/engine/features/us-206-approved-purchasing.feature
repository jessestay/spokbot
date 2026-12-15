Feature: Approved purchasing — buy only inside a pre-approved spec (US-206)
  As a Spokbot owner, I want purchases executed only inside
  a pre-approved spec and cap and verified against the
  receipt afterwards, so that no substitution, extra item,
  or over-cap charge is ever absorbed silently in my name.
  (Acceptance suite: engine/tests/approved-purchasing.test.js)

  Scenario: An order inside the spec and cap is allowed
    Given an order whose items match the approval's spec
      exactly and whose delivered total is at or under the
      cap
    When the order is validated
    Then it is allowed

  Scenario: No approval, no purchase
    Given an order with no approval at all
    When the order is validated
    Then it is not allowed

  Scenario: A substitution blocks the purchase
    Given an order that substitutes a different variant of
      an approved item
    When the order is validated
    Then it is not allowed and the reasons name the
      substitution

  Scenario: An extra item blocks the purchase
    Given an order carrying an item the approval does not
      name
    When the order is validated
    Then it is not allowed and the reasons name the extra
      item

  Scenario: A missing item or wrong quantity blocks the purchase
    Given an order missing an item the approval names, or
      carrying an approved item in a different quantity
    When the order is validated
    Then it is not allowed and the reasons name the
      deviation

  Scenario: A delivered total over the cap blocks the purchase
    Given an order whose items match the spec but whose
      delivered total is over the approval's cap
    When the order is validated
    Then it is not allowed and the reasons name the over-cap
      total

  Scenario: A receipt matching the spec and cap verifies
    Given a receipt whose charged total matches the approved
      spec's delivered total and is at or under the cap,
      with items matching the spec
    When the delivery is verified
    Then it is verified

  Scenario: A receipt charged over the cap does not verify
    Given a receipt whose charged total is over the
      approval's cap
    When the delivery is verified
    Then it is not verified and the differences name the
      over-cap charge

  Scenario: A receipt whose items differ does not verify
    Given a receipt whose items differ from the approved
      spec
    When the delivery is verified
    Then it is not verified and the differences name the
      item difference

  Scenario: A receipt total that differs from the spec is reported, never absorbed
    Given a receipt whose charged total differs from the
      delivered total the approved spec produces
    When the delivery is verified
    Then it is not verified and the differences name the
      total difference
