Feature: Local model concurrency gate (US-163 / US-FW-083)
  Scenario: Two local calls never run at once by default
    Given the local gate with its default limit
    When two local model calls are started at once
    Then only one runs at a time and the second starts after the first releases
  Scenario: A queued caller times out instead of waiting forever
    Given a gate whose only slot is held
    When a caller waits longer than the queue timeout
    Then it fails with a local_gate_timeout error
  Scenario: A throwing call still releases the gate
    Given a call that throws while holding the gate
    When it finishes
    Then the next queued caller proceeds
  Scenario: Cloud calls do not consume local slots
    Given the local gate
    When a non-local model name is checked
    Then it is not counted as a local model
  Scenario: Both local legs share one slot
    Given the gateway chain macf-local-smart and macf-local
    When their locality is checked
    Then both are local and count against the same gate
  Scenario: Queued callers are admitted FIFO
    Given a gate with queued callers
    When a slot frees
    Then callers start in arrival order
