# US-FW-115 — Payment-failure and suspension early warning, surfaced the same day

**Story:** As a Spokbot owner whose services depend on payments staying current, I want failed payments, past-due notices, removed autopays, and suspension risks detected in my notices and surfaced as their own alerts the day they are seen, so that I can act before a suspension instead of learning about one after the fact.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-195-payment-warning.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-115.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-115.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/payment-warning.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/paymentWatch.js`
lands. The contract the tests pin:

- `scanNotices(notices)` returns an alert for each
  notice that is a failed payment, a past-due notice, a
  removed autopay, or a suspension risk. A notice is
  `{ source, text }`. Each alert carries
  `{ kind, source, detail }`, where `kind` is one of
  `'failed_payment'`, `'past_due'`, `'autopay_removed'`,
  or `'suspension_risk'`, `source` is the notice's
  source, and `detail` is the notice's text. Routine
  receipts and confirmations produce no alert.
- `separateAlerts(items)` takes a mixed digest list of
  notices and returns `{ alerts, routine }` with every
  alert-class item in `alerts` (as alert objects) and
  the rest in `routine` — an alert is never buried
  inside a routine digest; it surfaces on its own the
  day it is seen.
- `dedupeAlerts(alerts, seenKeys)` returns only the
  alerts not already surfaced, where an alert's key is
  its `kind`, `source`, and `detail` joined as
  `kind|source|detail` and `seenKeys` is a list or set
  of such keys — the owner is warned once per problem,
  not hourly.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. Today the Muse operation scans the owner's
notices daily for exactly this class of trouble — failed
payments, past-due notices, removed autopays, and
suspension risks — and surfaces each one as its own
same-day alert, never buried in a routine digest, and
warns before a suspension rather than after one. Spokbot
has no such watch in this tree: nothing classifies a
notice into these alert kinds, separates alerts from
routine traffic, or dedupes them so the owner is warned
once per problem. This story is only that watch layer as
pure functions; wiring it into the live notice sources
follows in the same fix loop.

**Acceptance criteria:**

1. Given notices including a failed payment, a past-due notice, a removed autopay, and a suspension risk, When the notices are scanned, Then one alert per such notice is returned, each carrying its correct kind, its source, and its detail.
2. Given routine receipts and payment confirmations, When the notices are scanned, Then no alerts are produced for them.
3. Given a mixed digest list of alert-class and routine notices, When the items are separated, Then every alert-class item is in the alerts list and only routine items remain in the routine list.
4. Given alerts and the keys of alerts already surfaced, When the alerts are deduped, Then only the alerts whose kind, source, and detail key was not already seen are returned.

**Definition of Success:** Every failed payment, past-due notice, removed autopay, and suspension risk in the owner's notices becomes a typed alert surfaced on its own the day it is seen — never buried in a routine digest, never repeated once it has been surfaced — while routine receipts and confirmations pass through quietly.

## Tracking

- GitHub: `stories/US-FW-115-payment-failure-early-warning.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
