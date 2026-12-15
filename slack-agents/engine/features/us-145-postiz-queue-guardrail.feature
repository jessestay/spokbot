Feature: Postiz queue mode assigns Buffer-style slots (US-145)
  As an operator running a Spokbot crew, I want my crew's
  Postiz to assign the publish date itself when a post is
  queued — the next slot on the channel's grid that
  respects a hard minimum gap, the channel's daily cap
  when one is configured, and a stagger across a set's
  channels — so that queued posts spread across the day
  instead of bursting, with no external ledger in the loop.
  (Acceptance suite: engine/tests/postiz-queue-guardrail.test.js)

  Scenario: A queued post takes the next grid slot
    Given a channel with nothing scheduled and a request
      time of 09:00
    When the queue assigns a publish date
    Then the date is that day's 10:15 grid slot

  Scenario: The minimum gap pushes a post to a later slot
    Given a channel with a post already at 10:15 and a
      request time of 09:00
    When the queue assigns a publish date
    Then the date is 13:15, at least 2 hours after the
      existing post

  Scenario: A full day rolls to the next day's first slot
    Given a channel whose remaining grid slots today all
      sit within the gap of existing posts
    When the queue assigns a publish date
    Then the date is the next day's first valid grid slot,
      never an off-grid squeeze-in

  Scenario: A set fans out with the stagger
    Given one post queued to three channels in order
    When the queue assigns the legs
    Then the lead channel takes its grid slot and each
      following channel is offset by 20 more minutes

  Scenario: A configured daily cap rolls the extra post
    Given a channel with a daily cap of 2 and two posts
      already assigned today
    When the queue assigns another post
    Then it lands on the next day; and with no cap
      configured, the grid and the gap alone bound the day

  Scenario: A chain consumes exactly one slot
    Given a queued post whose value is a chain of several
      messages
    When its date is assigned
    Then the whole chain takes one slot and the next
      queued post still respects the gap from it

  Scenario: An explicit date is never reassigned
    Given a post created in schedule mode with an explicit
      date
    When it is saved
    Then the queue calculator is not consulted and the
      date stands exactly as chosen

  Scenario: Configuration governs the next assignment
    Given a channel whose queue grid is changed in
      configuration
    When the next queue-mode post is created
    Then the assignment follows the new grid with no code
      change
