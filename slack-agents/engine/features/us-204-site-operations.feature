Feature: Site operations — traverse, health, and restore-tested backups (US-204)
  As a Spokbot owner, I want my site traversed daily with
  every gap named and its backups judged on freshness and a
  successful restore test, so that a down site is the
  highest-priority incident and an unrestored backup is
  never mistaken for a safety net.
  (Acceptance suite: engine/tests/site-operations.test.js)

  Scenario: A fully healthy traverse
    Given per-page results where every page loaded with all
      of its expected content markers found
    When the traverse is evaluated
    Then the site is healthy and there are no gaps

  Scenario: A missing content marker is a named gap
    Given a page that loaded but is missing an expected
      content marker
    When the traverse is evaluated
    Then the site is not healthy and the gap names that page
      and the missing marker

  Scenario: A page that did not load is a named gap, never averaged away
    Given a page that did not load at all, alongside healthy
      pages
    When the traverse is evaluated
    Then the site is not healthy and the gap names that page
      and its load failure

  Scenario: A fresh, restore-tested backup set within retention is ok
    Given a backup set whose newest backup is less than a
      day old, within the keep count, with a successful
      restore test on record
    When the backup plan is judged
    Then it is ok with no problems

  Scenario: A backup set older than a day is stale
    Given a backup set whose newest backup is older than a
      day
    When the backup plan is judged
    Then it is not ok and the problems include stale

  Scenario: A backup never restore-tested is not yet a backup
    Given a backup set with no successful restore test ever
      recorded
    When the backup plan is judged
    Then it is not ok and the problems include
      never_restore_tested

  Scenario: Over-retention backups are named, never deleted
    Given more backups than the keep count
    When the backup plan is judged
    Then the problems include over_retention and the backups
      outside the keep window are named by id as data for a
      later prune step

  Scenario: No backups at all is stale
    Given no backups at all
    When the backup plan is judged
    Then it is not ok and the problems include stale

  Scenario: An unreachable site is code red
    Given the owner's site is unreachable
    When the incident is classified
    Then it is code_red, the highest priority class

  Scenario: A server error from the site is code red
    Given the owner's site answers with a server error
      status
    When the incident is classified
    Then it is code_red

  Scenario: A single degraded page is a gap
    Given the owner's site answers but a single page is
      degraded
    When the incident is classified
    Then it is gap, not code_red and not ok

  Scenario: A reachable, healthy site is ok
    Given the owner's site is reachable, answers 200, and no
      page is degraded
    When the incident is classified
    Then it is ok
