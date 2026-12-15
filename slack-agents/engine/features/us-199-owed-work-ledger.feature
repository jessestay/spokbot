Feature: The owed-work ledger: no promise without a mechanism (US-199)
  As the owner waiting on work the Spokbot crew promised me,
  I want every commitment recorded in a ledger that requires
  a live mechanism before the work can be called in motion
  and delivery evidence before it can be called done, so
  that no promised work silently sits unstarted, and
  finished work is never mistaken for work I have actually
  seen.
  (Acceptance suite: engine/tests/owed-work-ledger.test.js)

  Scenario: A commitment with a live mechanism opens a row
    Given a commitment and a live mechanism naming an agent
      run, a schedule, or a tracked item
    When the commitment is opened
    Then an open row is created carrying the commitment and
      the mechanism

  Scenario: A commitment with no mechanism is rejected
    Given a commitment with no mechanism, or a mechanism
      with no live identifier
    When opening is attempted
    Then it is rejected with the reason no_mechanism and no
      row is created

  Scenario: Finished work is not delivered work
    Given an open row
    When its work is recorded finished but no delivery is
      recorded
    Then the row stays open

  Scenario: Delivery evidence closes a row
    Given an open row and delivery evidence that the result
      was presented to the owner
    When delivery is recorded
    Then the row closes with the evidence stored

  Scenario: Delivery without evidence is refused
    Given an open row and a delivery attempt with no
      evidence
    When delivery is recorded
    Then it is refused and the row stays open

  Scenario: The sweep names all three defect kinds
    Given a ledger holding an open row whose mechanism no
      longer exists, a row whose work finished with no
      delivery recorded, and a row still open after its
      mechanism completed
    When the ledger is swept
    Then the defect list names all three defects against
      their rows

  Scenario: A clean ledger sweeps clean
    Given a ledger whose open rows all have live mechanisms
      and unfinished work, and whose finished rows were
      delivered and closed
    When the ledger is swept
    Then the defect list is empty
