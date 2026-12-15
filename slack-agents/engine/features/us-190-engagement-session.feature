Feature: Social engagement sessions run with study-first discipline, caps, and safety stops (US-190)
  As a Spokbot owner whose accounts engage on social
  platforms, I want each engagement session planned
  study-first under per-action caps and pacing, stopped
  immediately on any platform safety signal, and counted
  only from read-back-verified actions, so that my accounts
  grow without ever trading safety for volume.
  (Acceptance suite: engine/tests/engagement-session.test.js)

  Scenario: A planned session never exceeds the remaining count for any action type
    Given caps and done counts where some actions remain
    When a session is planned from a candidate list
    Then the plan contains no more of any action type than
      its cap minus its done count

  Scenario: A cap already hit contributes zero actions
    Given a cap that is already hit by the done count
    When a session is planned
    Then that action type appears zero times in the plan

  Scenario: Planned actions are paced by the minimum gap
    Given a configured minimum gap
    When a session is planned
    Then the first action's offset is 0 and every later
      action's offset is at least the minimum gap after the
      previous action's offset

  Scenario: A platform safety signal stops the session
    Given a platform warning, a lock notice, a rate-limit
      message, a CAPTCHA, or a verification demand
    When the session event is evaluated
    Then the result is stop

  Scenario: An ordinary event lets the session continue
    Given an ordinary session event that is none of those
      safety signals
    When the session event is evaluated
    Then the result is continue

  Scenario: Only read-back-verified actions are counted
    Given a mix of actions where only some carry a
      successful read-back verification
    When the actions are counted
    Then only the verified ones are counted and the rest
      are recorded as unverified
