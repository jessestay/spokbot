Feature: Direct-message concierge with standing instructions (US-189)
  As a Spokbot owner, I want my direct messages across
  platforms handled under each contact's standing
  instructions — business contacts get a drafted reply for my
  approval and personal contacts are surfaced as updates
  only — so that no business reply is missed and no personal
  conversation is ever answered for me.
  (Acceptance suite: engine/tests/dm-concierge.test.js)

  Scenario: A business contact is a concierge contact
    Given a business contact
    When the contact's mode is classified
    Then the mode is concierge

  Scenario: A personal contact is update-only
    Given a personal contact
    When the contact's mode is classified
    Then the mode is update_only

  Scenario: A concierge message gets a drafted reply
    Given a message from a concierge contact that needs a
      response
    When an action is planned
    Then the plan is a draft action carrying a drafted reply
      string

  Scenario: An update-only message is surfaced, never drafted
    Given a message from an update-only contact
    When an action is planned
    Then the plan surfaces the update with a null draft

  Scenario: A pure notification goes silent only when instructed
    Given a pure notification message from a contact whose
      standing instructions say no response is needed
    When an action is planned
    Then the plan is silent

  Scenario: The planner never plans a send
    Given any contact and any message
    When an action is planned
    Then the plan never carries a send action
