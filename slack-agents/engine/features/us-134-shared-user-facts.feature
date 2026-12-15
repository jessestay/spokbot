Feature: A small set of user facts is shared across all Bots (US-134)
  As a person working with the Spokbot crew in Slack, I want a
  fact I teach one Bot about me to be known to every Bot
  through a small shared user-facts scope, so that I do not
  have to repeat the same facts to each Bot separately.
  (Acceptance suite: engine/tests/shared-user-facts.test.js)

  Scenario: A fact taught to one Bot is known to another
    Given a user fact stored in the shared scope while the CTO works
    When the CMO recalls facts for the same subject
    Then the shared fact is returned to the CMO

  Scenario: Per-agent memory does not leak through the shared scope
    Given a fact stored only in the CTO's per-agent scope
    When the CMO recalls facts for the same subject
    Then that per-agent fact is not returned

  Scenario: A superseded shared fact is not recalled
    Given a shared fact superseded by a newer shared fact for the same slot
    When any Bot recalls the shared facts
    Then only the active successor is returned

  Scenario: Storing the same shared fact twice dedupes
    Given the same shared fact stored twice with different provenance
    When the shared facts are listed
    Then there is one record carrying both sources

  Scenario: PII is redacted in shared facts
    Given a shared fact containing an email address
    When it is stored and recalled
    Then the recalled text carries the redacted form

  Scenario: The merged context block stays reference-only and scoped
    Given shared facts, the CTO's own facts, and the CMO's own facts
    When the CTO builds its memory context
    Then the block contains the shared and CTO facts, is marked
      reference-data-only, and contains no CMO per-agent fact
