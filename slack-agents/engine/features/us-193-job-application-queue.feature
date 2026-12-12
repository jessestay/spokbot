Feature: The job-application engine's queue discipline (US-193)
  As a Spokbot owner whose engine applies to jobs on my
  behalf, I want the daily queue sweep to record only
  verified submissions in an append-only ledger, surface
  any question only I can answer instead of inventing one,
  and account for the day with its full composition, so
  that I can trust the application counts and no
  application silently stalls or double-submits.
  (Acceptance suite: engine/tests/job-application-queue.test.js)

  Scenario: A new verified submission is appended to the ledger
    Given a ledger and a verified submission entry with a
      new confirmation identity
    When the submission is recorded
    Then it is appended to the ledger and the result reports
      it added

  Scenario: A duplicate submission is rejected and the ledger is unchanged
    Given a ledger already holding an entry with the same
      confirmation identity
    When the same submission is recorded again
    Then it is rejected as a duplicate and the ledger's
      content is byte-identical to before the attempt

  Scenario: The ledger is append-only
    Given the queue module
    When its surface is inspected
    Then it exposes no update or remove function

  Scenario: A blocked question is surfaced verbatim and never answered
    Given an application stopped on a question only the
      owner can answer
    When the blocked question is surfaced
    Then the result is blocked and carries the exact
      question text, and no answer to that question appears
      anywhere in the result

  Scenario: The daily accounting carries its composition
    Given a day's verified submissions, target, queue, and
      blocked list
    When the daily accounting is produced
    Then it returns the verified submission count, the
      target, the queued count, the blocked count, and each
      blocked item's question

  Scenario: The next batch skips blocked items without dropping them
    Given a queue mixing workable and blocked items
    When the next batch of a given size is taken
    Then it contains that many workable items in queue
      order, skipping blocked ones, and the blocked items
      remain in the queue
