# US-FW-106 — Email triage and the twice-daily digest

**Story:** As a Spokbot owner, I want my email triaged twice a day into a digest that surfaces alerts separately and advances its read watermark only on a complete read, so that court notices, delivery failures, and payment problems are never buried or silently skipped.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-186-email-digest.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-106.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-106.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/email-digest.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/emailDigest.js`
lands. The contract the tests pin:

- `selectNewMessages(messages, watermark)` returns only
  messages whose `internalDate` is after the watermark
  (all of them when the watermark is null), sorted oldest
  first.
- `advanceWatermark(watermark, messages)` returns the
  newest `internalDate` seen, never moving backward; an
  empty list returns the watermark unchanged.
- `classifyMessage(message)` returns
  `court_or_delivery_alert` for court notices and
  delivery-failure notices, `payment_problem` for
  failed/past-due payment notices, `application_or_school`
  for job-application and school notices, and `routine`
  otherwise. Classification reads the message's own
  subject/sender/kind fields.
- `buildDigest({ messages, watermark, readComplete })`
  returns `{ alerts, items, newWatermark, coverage }` —
  alerts (`court_or_delivery_alert` + `payment_problem`)
  first and separate from routine items; `coverage` is
  `full` and `newWatermark` advances only when
  `readComplete` is true; when a read was incomplete
  (`readComplete` false), `coverage` is `partial` and the
  watermark does NOT advance, so the next run re-covers
  the window.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation reads the owner's
Gmail twice a day, triages what arrived since the last
read, and delivers a digest — with failed payments,
past-due notices, and removed autopays scanned daily as
their own alert, never buried in a digest, and court or
delivery items surfaced first. Spokbot has no equivalent:
nothing in this tree selects new mail against a watermark,
classifies a message by urgency, or builds a digest that
can prove its read was complete before advancing. This
story is only that triage layer: watermark selection,
classification, and digest assembly. The scheduled
twice-daily run and the live mailbox read follow in the
same fix loop.

**Acceptance criteria:**

1. Given a list of messages and a watermark, When new messages are selected, Then only messages whose internalDate is after the watermark are returned, sorted oldest first.
2. Given a list of messages and a null watermark, When new messages are selected, Then all messages are returned, sorted oldest first.
3. Given a watermark and a list of messages, When the watermark is advanced, Then it becomes the newest internalDate seen and never moves backward, and an empty list leaves it unchanged.
4. Given a court notice or a delivery-failure notice, When the message is classified, Then it is classified as `court_or_delivery_alert`.
5. Given a failed or past-due payment notice, When the message is classified, Then it is classified as `payment_problem`; given a job-application or school notice, When it is classified, Then it is `application_or_school`; given any other message, When it is classified, Then it is `routine`.
6. Given a digest built from a mix of alert-class and routine messages, When the digest is built, Then the alert-class messages appear in `alerts`, separate from the routine `items`, so an alert-class message is never buried among routine items.
7. Given a complete read, When the digest is built, Then coverage is `full` and the watermark advances; given an incomplete read, When the digest is built, Then coverage is `partial` and the watermark does not advance, so the next run re-covers the window.

**Definition of Success:** The owner receives a twice-daily digest in which every message newer than the last complete read appears exactly once, alert-class messages stand apart from routine items at the top, and the watermark provably never advances past a message no run has fully read — an incomplete read is reported as partial coverage and re-covered on the next run instead of silently dropping mail.

## Tracking

- GitHub: `stories/US-FW-106-email-digest-watermark.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
