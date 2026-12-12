Feature: A credential change is done only on a live proof (US-202)
  As a Spokbot owner, I want a credential change to count as
  done only when a live authentication against the real
  service succeeds with the stored value, so that a mangled
  password is never reported as verified.
  (Acceptance suite: engine/tests/credential-proof.test.js)

  Scenario: A live success with a matching hash proves the credential
    Given a stored hash and a submitted-form hash that match
      and a live authentication that succeeded with the
      stored value
    When proof is assessed
    Then the result is proven true

  Scenario: Copies agreeing with each other proves nothing
    Given matching stored and form hashes but no live
      authentication attempted
    When proof is assessed
    Then the result is not proven with the reason copies_only

  Scenario: A failed live authentication is not proof
    Given matching stored and form hashes and a live
      authentication that failed
    When proof is assessed
    Then the result is not proven with the reason auth_failed

  Scenario: A live success for a different value is not proof of the stored one
    Given a live authentication that succeeded but a stored
      hash that does not match the submitted hash
    When proof is assessed
    Then the result is not proven with the reason
      hash_mismatch

  Scenario: No failures means attempts are allowed
    Given no failed proof attempts
    When the attempt gate is checked
    Then further attempts are allowed

  Scenario: A failed proof blocks retries during the cooldown
    Given a failed proof and a current time still inside the
      cooldown after that failure
    When the attempt gate is checked
    Then attempts are blocked and the gate names when a
      retry is allowed

  Scenario: Attempts are allowed again after the cooldown
    Given a failed proof and a current time at or past the
      end of the cooldown
    When the attempt gate is checked
    Then attempts are allowed again
