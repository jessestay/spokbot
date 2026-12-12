Feature: Email triage and the twice-daily digest (US-186)
  As a Spokbot owner, I want my email triaged twice a day
  into a digest that surfaces alerts separately and advances
  its read watermark only on a complete read, so that court
  notices, delivery failures, and payment problems are never
  buried or silently skipped.
  (Acceptance suite: engine/tests/email-digest.test.js)

  Scenario: Only messages after the watermark are selected, oldest first
    Given a list of messages and a watermark
    When new messages are selected
    Then only messages whose internalDate is after the
      watermark are returned, sorted oldest first

  Scenario: A null watermark selects everything
    Given a list of messages and a null watermark
    When new messages are selected
    Then all messages are returned, sorted oldest first

  Scenario: The watermark only ever moves forward
    Given a watermark and a list of messages
    When the watermark is advanced
    Then it becomes the newest internalDate seen and never
      moves backward, and an empty list leaves it unchanged

  Scenario: Court and delivery-failure notices classify as alerts
    Given a court notice or a delivery-failure notice
    When the message is classified
    Then it is classified as court_or_delivery_alert

  Scenario: Payment, application, school, and routine classification
    Given a failed or past-due payment notice, a
      job-application or school notice, and any other message
    When each message is classified
    Then the payment notice is payment_problem, the
      application or school notice is application_or_school,
      and the other message is routine

  Scenario: Alerts are never buried among routine items
    Given a digest built from a mix of alert-class and
      routine messages
    When the digest is built
    Then the alert-class messages appear in alerts, separate
      from the routine items

  Scenario: A partial read never advances the watermark
    Given a complete read and an incomplete read
    When each digest is built
    Then the complete read reports full coverage and advances
      the watermark, and the incomplete read reports partial
      coverage and does not advance the watermark
