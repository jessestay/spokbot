Feature: Crew updates move the staging Bridge with no human touching it (US-126)
  As a Spokbot crew agent, I want to post my run's work to the
  staging Bridge through its crew-update API and verify the
  update is present in the staging board's state afterwards, so
  that the board reflects crew work on its own.
  (Acceptance suite: engine/tests/bridge-crew-update.test.js)

  Scenario: A log update lands on the staging board and is verified
    Given a completed unit of crew work
    When the crew agent posts a "log" crew update to the
      staging Bridge
    Then the entry is found in the staging board's state on
      re-read, with the agent as actor and the work and its
      verification in the detail

  Scenario: A 200 from the POST alone is not proof
    Given the crew-update POST returns 200
    When the re-read state does not contain the entry
    Then the update is reported as failed — never as posted

  Scenario: Crew updates never go to the live Bridge
    Given a crew update addressed to the live Bridge URL
    When the call is made
    Then the client refuses before any network call: crew
      updates go to staging only

  Scenario: A down staging Bridge is a named failure, not a fallback
    Given the staging Bridge is down
    When a crew update is attempted
    Then the failure is surfaced with the staging target named,
      and nothing is posted to the live Bridge instead

  Scenario: Mission moves and owner decisions ride the same contract
    Given a run that moved a mission or surfaced an owner-only
      decision
    When the crew agent reports it
    Then it sends mission_status or decision_add respectively,
      in addition to the log entry, and each is verified in
      state the same way
