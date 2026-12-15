Feature: US-162 — The final reply is the assembled team package on every path, and named-tool claims need receipts
  Persona campaign R-CEO-2 re-run 6 (Gate 3) scored FAILS on the
  plan §2 final-package shape: US-161's in-thread milestones and
  self-trigger guard were live-proven, but the final reply was not
  the assembled package because grounding accepted the regenerated
  reply and finalize only assembled the package on the fallback
  path; the accepted reply claimed the one-pager was shared using
  the mcp_slack_slack_post_message tool, which no receipt backs;
  and CRO's mostly-narration milestone passed the usability check
  on the strength of one substantive opening sentence.

  Scenario: The package is the final reply on the success path too
    Given a completed run carrying specialist sub-results and a reply that passed grounding on its own
    When the final reply is resolved
    Then the final reply is the assembled team package, with a section per included specialist and the receipts line

  Scenario: A gap leg appears in the final package on every path
    Given a completed run carrying specialist sub-results where one expected leg failed or produced only narration
    When the final reply is resolved
    Then the package text names that leg as an explicit gap and the package is not complete

  Scenario: A run with no sub-results keeps its own reply
    Given a completed run carrying no specialist sub-results
    When the final reply is resolved
    Then the original reply text is returned unchanged and no package was used

  Scenario: Mixed narration is judged by proportion
    Given a completed sub-result that opens with one substantive sentence and is then mostly planned-action narration
    When sub-result usability is judged
    Then it is unusable, while a mostly substantive sub-result with at most one minor narration sentence is usable

  Scenario: A named-tool claim requires a matching receipt
    Given a reply claiming work was done using a specific named tool and ok receipts naming only other tools
    When reply grounding runs
    Then a named_tool violation is reported, and the same claim with an ok receipt for exactly that tool reports no named_tool violation

  Scenario: An honest tool limitation is not a claim
    Given a reply stating a named tool is not granted or not available
    When reply grounding runs
    Then no named_tool violation is reported
