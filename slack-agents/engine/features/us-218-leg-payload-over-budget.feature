Feature: US-218 — A delegation leg whose fixed context alone exceeds the payload budget fails fast
  US-FW-140 (Gate 3, R-CEO-2 re-run 32): the CMO and CCO legs never
  reached a tool call. Shaping engaged on a ~176,000-token payload
  but the shaped estimate was still 6,440 / 6,420 against the 5,000
  budget — the fixed text (system prompt + context + expert lenses
  + memory injection) plus core definitions exceed the budget on
  their own, and createToolShaping returned that silently as a
  normal shaped result. Both local smart routes then timed out at
  300 seconds each per leg and neither leg wrote any artifact.

  Scenario: Shaping reports the over-budget state when fixed text alone exceeds the budget
    Given a toolbox whose fixed text plus core definitions exceed the payload budget
    When createToolShaping shapes the attachment
    Then the shaping reports overBudget true and exposes fixedTokens

  Scenario: An over-budget turn is refused before any model call
    Given a generateWithTools turn whose shaping is over budget
    When the turn is prepared
    Then no model call is made and the turn fails with error class payload_over_budget

  Scenario: A shaped turn that fits proceeds exactly as before
    Given a toolbox whose full attachment exceeds the budget but whose fixed text plus core fits
    When createToolShaping shapes the attachment
    Then the shaping reports overBudget false, its estimate is at or under budget, and the turn proceeds shaped

  Scenario: A payload that fits in full mode is unchanged
    Given a toolbox whose full attachment fits the budget
    When createToolShaping runs
    Then it returns null

  Scenario: A re-run 32 shaped CMO/CCO leg fails in seconds, not after two route timeouts
    Given a delegation payload whose shaped estimate is above budget
    When the leg is invoked
    Then it surfaces as a failed leg with the payload-over-budget reason and no model-route timeout is consumed
