Feature: Email drafting in the owner's voice, drafts only (US-187)
  As a Spokbot owner, I want email drafted in my voice and
  saved as a draft for my review, so that outbound mail
  reads the way I write and nothing is ever sent without my
  approval.
  (Acceptance suite: engine/tests/email-drafting.test.js)

  Scenario: Spelled-out money is compacted
    Given draft text containing a spelled-out billion or
      million magnitude
    When the money is compacted
    Then the text carries the compact dollar form

  Scenario: Em dashes and semicolons are voice violations
    Given draft text containing an em dash or a semicolon
    When voice violations are checked
    Then the result includes em_dash or semicolon
      respectively

  Scenario: Spelled-out money is a voice violation
    Given draft text containing a spelled-out magnitude the
      compactMoney rule covers
    When voice violations are checked
    Then the result includes spelled_out_money

  Scenario: A defensive hedge is a voice violation
    Given draft text that labels its own claim with a
      defensive hedge phrase
    When voice violations are checked
    Then the result includes defensive_hedge

  Scenario: A draft addressed by internal id is not addressed by name
    Given a draft whose recipient is an internal id token,
      and a draft whose recipient is a name or email address
    When each recipient is checked
    Then the id-addressed draft is not addressed by name and
      the named draft is

  Scenario: An unapproved send is refused as drafts-only
    Given a send action with no recorded owner approval
    When the outbound guard runs
    Then it is refused with reason drafts_only

  Scenario: An approved send and any draft creation are allowed
    Given a send action with the owner's approval recorded,
      and a create-draft action
    When the outbound guard runs on each
    Then both are allowed
