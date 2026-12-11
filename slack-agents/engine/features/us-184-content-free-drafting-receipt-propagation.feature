Feature: US-184 — Content-free drafting artifacts assemble as gaps, and engine-recorded sub-result receipts reach the package receipts line
  US-FW-104 (Gate 3, R-CEO-2 re-run 21): the package included a
  drafting leg whose artifact merely restated the original request
  verbatim — the echo rule compared judged content only against
  the leg's own longer task text, with exact equality — and the
  package receipts line read "none recorded" even though every
  leg's fileWrite succeeded, because the line is built only from
  the caller-supplied parent ledger and sub-result provenance
  (engine-recorded toolResults vs leg self-reported receipts) is
  discarded in normalization.

  Scenario: Artifact content equal to the original request is content-free
    Given a drafting leg whose judged artifact content restates the assembly task text exactly, while its own leg task text is longer and different
    When its usability is judged against the assembly task text
    Then it is not usable

  Scenario: Artifact content contained in the leg task is content-free
    Given a leg whose judged artifact content is a verbatim sentence of its own leg task text
    When its usability is judged
    Then it is not usable

  Scenario: A content-free leg assembles as a gap
    Given a content-free drafting leg among the expected steps
    When the team package is assembled
    Then the leg is an explicit gap and its restated content is not package content

  Scenario: A genuine draft stays usable
    Given a leg whose judged artifact content is a real draft differing from both task texts
    When its usability is judged
    Then it stays usable

  Scenario: No task text, no content-free judgement
    Given a leg with judged artifact content and no task text supplied
    When its usability is judged
    Then this story's rules make no judgement

  Scenario: Engine-recorded tool results reach the receipts line
    Given an included leg in the live relay shape with a successful engine-recorded fileWrite and an empty caller ledger
    When the team package is assembled
    Then the receipts line names fileWrite

  Scenario: A leg's self-reported receipts are never credited
    Given an included leg carrying only a self-reported receipts field and an empty caller ledger
    When the team package is assembled
    Then the receipts line reads none recorded

  Scenario: Failed or gap-leg tool results are not credited
    Given legs whose engine-recorded tool results failed, or which assembled as gaps
    When the team package is assembled
    Then none of their tools appear in the receipts line

  Scenario: Ledger and included-leg records merge without duplication
    Given a caller ledger naming webFetch and an included leg's engine-recorded fileWrite
    When the team package is assembled
    Then the receipts line names webFetch then fileWrite, each once
