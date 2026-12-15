Feature: US-181 — A research leg needs a source receipt, and text-leg relevance must be concentrated
  US-FW-101 (Gate 3, R-CEO-2 re-run 18): the package machinery held,
  but the one included leg was a research summary about a different
  product, carrying no source receipt at all. US-171's relevance
  count was satisfied by echo words scattered through the prose,
  and the assembly's normalization never sees live tool work
  because live agents return toolResults, not receipts.

  Scenario: A receipt-free research leg is not usable
    Given a completed text-only research leg whose prose is on the subject of its own task text
    And the leg carries no successful source-consulting receipt
    When the leg is judged with the package task text supplied
    Then it is not usable

  Scenario: The receipt-free research leg assembles as an explicit gap
    Given the same leg assembled into a package with usable legs
    When the team package is assembled
    Then the leg is an explicit gap, its prose is not package content, and the package is not complete

  Scenario: A research leg with a successful source receipt stays usable
    Given a completed text-only research leg with an ok webFetch receipt
    When the leg is judged
    Then the source-evidence rule does not reject it

  Scenario: The live relay shape's toolResults count as receipts
    Given a research leg whose inner result carries toolResults with an ok webFetch entry
    When the leg is normalized and judged
    Then it is not rejected by the source-evidence rule
    And given the same shape with only a failed webFetch entry, it is rejected

  Scenario: A non-research text leg is not source-evidence judged
    Given a completed text-only messaging leg carrying no receipts
    When the leg is judged
    Then the source-evidence rule makes no judgement

  Scenario: Diluted relevance is not usable
    Given a text-only leg whose subject-term overlap with its own task text is scattered one term per sentence
    And the leg carries a successful source receipt
    When the leg is judged
    Then it is not usable

  Scenario: Concentrated relevance stays usable
    Given a text-only leg with one sentence carrying at least two subject terms of its own task text
    When the leg is judged
    Then the concentrated-relevance rule does not reject it

  Scenario: Without any task text the new rules make no judgement
    Given a completed text-only research leg judged with no task text supplied at all
    When the new rules are evaluated
    Then the pre-existing usability rules apply exactly as before
