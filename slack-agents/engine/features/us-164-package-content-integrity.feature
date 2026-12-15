Feature: US-164 — Package content integrity (US-FW-084)
  Schema narration is a gap in every sub-result shape, and package
  receipts name only tools that succeeded.

  Scenario: Live relay schema narration is not usable
    Given a completed sub-result in the live relay shape whose response is "I have loaded the full argument schema for the tool vikunjaComment"
    When isUsableSubResult runs
    Then it returns false

  Scenario: A schema-narration leg assembles as an explicit gap
    Given an assembled package whose expected CCO leg produced only schema narration
    When assembleTeamPackage runs
    Then the CCO leg is an explicit gap, complete is false, and no narration text appears as package content

  Scenario: An error receipt in the engine ledger shape names no tool
    Given a run ledger receipt with tool "vikunjaComment" and status "error" and no ok field
    When assembleTeamPackage builds its receipts line
    Then "vikunjaComment" is not named, and a tool with status "ok" is named

  Scenario: A failed receipt backs nothing in either shape
    Given a receipt with ok false for one tool and ok true for another
    When the receipts line is built
    Then only the ok tool is named
