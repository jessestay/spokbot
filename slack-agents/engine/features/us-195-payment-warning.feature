Feature: Payment-failure and suspension early warning, surfaced the same day (US-195)
  As a Spokbot owner whose services depend on payments
  staying current, I want failed payments, past-due
  notices, removed autopays, and suspension risks detected
  in my notices and surfaced as their own alerts the day
  they are seen, so that I can act before a suspension
  instead of learning about one after the fact.
  (Acceptance suite: engine/tests/payment-warning.test.js)

  Scenario: Each trouble notice becomes a typed alert
    Given notices including a failed payment, a past-due
      notice, a removed autopay, and a suspension risk
    When the notices are scanned
    Then one alert per such notice is returned, each
      carrying its correct kind, its source, and its detail

  Scenario: Routine receipts and confirmations produce no alert
    Given routine receipts and payment confirmations
    When the notices are scanned
    Then no alerts are produced for them

  Scenario: Alerts are separated out of a mixed digest
    Given a mixed digest list of alert-class and routine
      notices
    When the items are separated
    Then every alert-class item is in the alerts list and
      only routine items remain in the routine list

  Scenario: An alert already surfaced is not repeated
    Given alerts and the keys of alerts already surfaced
    When the alerts are deduped
    Then only the alerts whose kind, source, and detail key
      was not already seen are returned
